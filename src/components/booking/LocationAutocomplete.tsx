"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { ChevronDown, MapPin, Plane, Train, Navigation, Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { UK_AIRPORTS } from "@/constants"
import { locationInPlaces, type PricedPlace } from "@/lib/services/route-fare-service"
import type { Location } from "@/types"

interface LocationAutocompleteProps {
  value: string
  onChange: (value: string) => void
  onLocationSelect?: (location: Location) => void
  placeholder?: string
  icon?: "MapPin" | "Plane" | "Train"
  label?: string
  className?: string
  /** "icon" puts the use-my-location control inside the field so rows stay aligned. */
  geoButton?: "link" | "icon"
  id?: string
  /**
   * When set, only addresses inside these zones can be chosen (the zones that
   * have fixed route fares). null/undefined = any UK address.
   */
  allowedPlaces?: PricedPlace[] | null
  /**
   * Places listed first in the dropdown (and by the ▾ button) — e.g. airports
   * and fixed-price zones — while any other UK address can still be chosen.
   */
  featuredPlaces?: PricedPlace[] | null
  disabled?: boolean
}

interface Suggestion {
  description: string
  placeId: string
  mainText: string
  secondaryText: string
  types: string[]
  location: Location
  /** Set for Google Places results: the full location is loaded when picked. */
  googlePlaceId?: string
}

type GoogleSuggestion = { placeId: string; mainText: string; secondaryText: string; types: string[] }

function newSessionToken(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "")
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
}

/** Google Places suggestions, or null when Google isn't set up (then OpenStreetMap is used). */
async function fetchGoogleSuggestions(query: string, session: string): Promise<Suggestion[] | null> {
  const res = await fetch(`/api/places/autocomplete?q=${encodeURIComponent(query)}&session=${session}`)
  if (!res.ok) return null
  const data = (await res.json()) as { suggestions?: GoogleSuggestion[] }
  return (data.suggestions ?? []).map((g) => {
    const description = [g.mainText, g.secondaryText].filter(Boolean).join(", ")
    const types: string[] = []
    if (g.types.includes("airport")) types.push("airport")
    if (g.types.some((t) => t === "train_station" || t === "transit_station" || t === "subway_station")) {
      types.push("transit_station")
    }
    return {
      description,
      placeId: `g-${g.placeId}`,
      mainText: g.mainText,
      secondaryText: g.secondaryText,
      types,
      googlePlaceId: g.placeId,
      location: {
        formattedAddress: description,
        latitude: 0,
        longitude: 0,
        placeId: g.placeId,
        postcode: "",
        city: "",
        country: "United Kingdom",
      },
    }
  })
}

const DISTRICT = /^[A-Z]{1,2}\d[A-Z\d]?$/i

/** The house number at the start of a typed address ("28", "12A", "4-6"), else "". */
function houseNumberOf(query: string): string {
  const m = query.trim().match(/^(\d{1,4}[A-Za-z]?(?:\s*-\s*\d{1,4}[A-Za-z]?)?)[\s,]+\S/)
  return m ? m[1].replace(/\s+/g, "").toUpperCase() : ""
}

function placeAirport(place: PricedPlace) {
  const codes = place.areas.map((a) => a.trim().toUpperCase())
  return UK_AIRPORTS.find((a) => codes.includes(a.code))
}

/** Does the typed text match this priced place (its name or one of its postcodes/towns)? */
function placeMatchesText(place: PricedPlace, text: string): boolean {
  const q = text.trim().toLowerCase()
  if (!q) return true
  if (place.label.toLowerCase().includes(q)) return true
  if (place.areas.some((a) => a.toLowerCase().startsWith(q) || q.startsWith(a.toLowerCase()))) return true
  const airport = placeAirport(place)
  return Boolean(airport && airport.name.toLowerCase().includes(q))
}

async function geocodePlace(place: PricedPlace): Promise<{ lat: number; lng: number } | null> {
  const district = place.areas.find((a) => DISTRICT.test(a.trim()))
  if (district) {
    try {
      const r = await fetch(`https://api.postcodes.io/outcodes/${encodeURIComponent(district.trim())}`)
      const d = await r.json()
      if (d?.result?.latitude) return { lat: d.result.latitude, lng: d.result.longitude }
    } catch {
      // fall through to a name search
    }
  }
  for (const q of [place.label, ...place.areas]) {
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&countrycodes=gb&limit=1`
      )
      const d = await r.json()
      if (d?.[0]) return { lat: parseFloat(d[0].lat), lng: parseFloat(d[0].lon) }
    } catch {
      // try the next name
    }
  }
  return null
}

/** Turn a priced place into a Location that matches its own route fares. */
async function placeToLocation(place: PricedPlace): Promise<Location> {
  const airport = placeAirport(place)
  if (airport) {
    return {
      formattedAddress: `${airport.name} (${airport.code})`,
      latitude: airport.location.latitude,
      longitude: airport.location.longitude,
      placeId: `airport-${airport.code}`,
      postcode: airport.postcode,
      city: airport.city,
      country: "United Kingdom",
    }
  }
  const district = place.areas.find((a) => DISTRICT.test(a.trim()))?.trim().toUpperCase() ?? ""
  const town = place.areas.find((a) => !DISTRICT.test(a.trim()) && a.trim().length > 2)?.trim() ?? ""
  const coords = await geocodePlace(place)
  return {
    formattedAddress: place.label,
    latitude: coords?.lat ?? 0,
    longitude: coords?.lng ?? 0,
    placeId: `zone-${place.label}`,
    postcode: district,
    city: town,
    country: "United Kingdom",
  }
}

/** Nominatim often leaves the postcode out — look it up from the coordinates (postcodes.io, one request). */
async function fillMissingPostcodes(list: Suggestion[]): Promise<void> {
  const missing = list.filter((s) => !s.location.postcode && Number.isFinite(s.location.latitude))
  if (missing.length === 0) return
  try {
    const res = await fetch("https://api.postcodes.io/postcodes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        geolocations: missing.map((s) => ({
          latitude: s.location.latitude,
          longitude: s.location.longitude,
          radius: 2000,
          limit: 1,
        })),
      }),
    })
    const data: { result?: { result?: { postcode?: string }[] | null }[] } = await res.json()
    data?.result?.forEach((r, i) => {
      const pc = r?.result?.[0]?.postcode
      if (pc && missing[i]) missing[i].location.postcode = pc
    })
  } catch {
    // Without a postcode the address can still match a zone by town or airport name.
  }
}

const UK_CENTER = { lat: 52.3555, lng: -1.1743 }

export function LocationAutocomplete({
  value,
  onChange,
  onLocationSelect,
  placeholder = "Enter pickup location",
  icon = "MapPin",
  label,
  className,
  geoButton = "link",
  id,
  allowedPlaces,
  featuredPlaces,
  disabled = false,
}: LocationAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [loading, setLoading] = useState(false)
  const [geoLoading, setGeoLoading] = useState(false)
  const [focused, setFocused] = useState(false)
  const [notCovered, setNotCovered] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [picking, setPicking] = useState(false)
  /** Opened from the ▾ button: list every place, ignoring what is typed. */
  const [showAll, setShowAll] = useState(false)
  /** True while the dropdown shows Google results (it then needs Google's attribution). */
  const [usingGoogle, setUsingGoogle] = useState(false)
  /** false once the site answers that Google isn't set up, so we stop asking. */
  const googleRef = useRef<boolean | null>(null)
  const sessionRef = useRef<string>("")
  const inputRef = useRef<HTMLInputElement>(null)
  // "enforced": only places in allowedPlaces may be chosen.
  // "restricted" (list mode): show places first + addresses, with the ▾ list button.
  const enforced = Array.isArray(allowedPlaces)
  const listPlaces = enforced ? allowedPlaces : Array.isArray(featuredPlaces) ? featuredPlaces : null
  const restricted = Array.isArray(listPlaces)
  const placesRef = useRef(allowedPlaces)
  useEffect(() => {
    placesRef.current = allowedPlaces
  }, [allowedPlaces])
  const containerRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const fetchSuggestions = useCallback(async (query: string) => {
    if (query.length < 3) {
      setSuggestions([])
      return
    }

    setLoading(true)
    try {
      const places = placesRef.current
      // Google Places first (house numbers, terminals, hotels...), when the site has a key.
      if (!Array.isArray(places) && googleRef.current !== false) {
        if (!sessionRef.current) sessionRef.current = newSessionToken()
        const google = await fetchGoogleSuggestions(query, sessionRef.current).catch(() => null)
        if (google) {
          googleRef.current = true
          setUsingGoogle(true)
          setSuggestions(google)
          setLoading(false)
          return
        }
        if (googleRef.current === null) googleRef.current = false
      }
      setUsingGoogle(false)
      const limit = Array.isArray(places) ? 15 : 6
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&countrycodes=gb&addressdetails=1&limit=${limit}`
      const res = await fetch(url, {
        headers: { "User-Agent": "BlueStarCars/1.0 (bstcars.co)" },
      })
      const data = await res.json()
      // OpenStreetMap rarely knows UK house numbers: "28 Canterbury Avenue, Slough"
      // comes back as just the street. Keep the number the customer typed.
      const typedNumber = houseNumberOf(query)

      const mapped: Suggestion[] = data.map((item: any) => {
          const addr = item.address || {}
          const houseNumber: string = addr.house_number || (addr.road && item.class === "highway" ? typedNumber : "")
          if (houseNumber && addr.road) {
            const town = addr.city || addr.town || addr.village || ""
            const street = `${houseNumber} ${addr.road}`
            const full = [street, addr.suburb, town, addr.postcode].filter(Boolean).join(", ")
            const placeId = String(item.place_id || item.osm_id || "")
            return {
              description: full,
              placeId,
              mainText: street,
              secondaryText: [addr.suburb, town, addr.postcode].filter(Boolean).join(", "),
              types: [],
              location: {
                formattedAddress: full,
                latitude: parseFloat(item.lat),
                longitude: parseFloat(item.lon),
                placeId,
                postcode: addr.postcode || "",
                city: town,
                country: addr.country || "United Kingdom",
              },
            }
          }
          const parts: string[] = []
          if (addr.road) parts.push(addr.road)
          if (addr.city || addr.town || addr.village) parts.push(addr.city || addr.town || addr.village)
          if (addr.state) parts.push(addr.state)
          if (addr.postcode) parts.push(addr.postcode)
          const secondaryText = parts.join(", ") || item.display_name?.split(",").slice(1, 3).join(",") || ""

          const types: string[] = []
          if (item.type === "aerodrome" || item.class === "aeroway") types.push("airport")
          if (item.type === "railway" || item.class === "railway") types.push("transit_station")

          const description = item.display_name || ""
          const placeId = String(item.place_id || item.osm_id || "")
          return {
            description,
            placeId,
            // The place's own name ("Heathrow Airport") reads better than its road ("Inner Ring West").
            mainText: item.name || parts[0] || item.display_name?.split(",")[0] || "",
            secondaryText,
            types,
            location: {
              formattedAddress: description,
              latitude: parseFloat(item.lat),
              longitude: parseFloat(item.lon),
              placeId,
              postcode: addr.postcode || "",
              city: addr.city || addr.town || addr.village || "",
              country: addr.country || "United Kingdom",
            },
          }
        })

      if (Array.isArray(places)) {
        await fillMissingPostcodes(mapped)
        setSuggestions(mapped.filter((s) => locationInPlaces(s.location, places)).slice(0, 6))
      } else {
        setSuggestions(mapped)
      }
    } catch {
      setSuggestions([])
    }
    setLoading(false)
  }, [])

  function debouncedFetch(query: string) {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => fetchSuggestions(query), 300)
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value
    onChange(val)
    setNotCovered(null)
    setShowAll(false)
    setActiveIndex(0)
    setShowSuggestions(true)
    debouncedFetch(val)
  }

  /** Accept a location only if it is inside the allowed zones. */
  function chooseLocation(loc: Location) {
    onChange(loc.formattedAddress)
    setShowSuggestions(false)
    const places = placesRef.current
    if (Array.isArray(places) && !locationInPlaces(loc, places)) {
      setNotCovered("We don't have a fixed price for this location yet. Please choose one of the covered areas.")
      return
    }
    setNotCovered(null)
    onLocationSelect?.(loc)
  }

  async function selectPlace(place: PricedPlace) {
    onChange(place.label)
    setShowSuggestions(false)
    setPicking(true)
    try {
      chooseLocation(await placeToLocation(place))
    } finally {
      setPicking(false)
    }
  }

  // Places (zones) that match what the customer has typed, shown first in the dropdown.
  const placeMatches = restricted
    ? showAll
      ? listPlaces!
      : value.trim().length >= 2
        ? listPlaces!.filter((p) => placeMatchesText(p, value)).slice(0, enforced ? undefined : 6)
        : []
    : []
  const addressMatches = restricted && !showAll && value.trim().length >= 3 ? suggestions : []

  function toggleList() {
    if (showSuggestions && showAll) {
      setShowSuggestions(false)
      return
    }
    setShowAll(true)
    setActiveIndex(0)
    setShowSuggestions(true)
    inputRef.current?.focus()
  }
  const optionCount = placeMatches.length + addressMatches.length

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!restricted) return
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setShowSuggestions(true)
      setActiveIndex((i) => Math.min(i + 1, Math.max(optionCount - 1, 0)))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === "Enter" && showSuggestions && optionCount > 0) {
      e.preventDefault()
      const i = Math.min(activeIndex, optionCount - 1)
      if (i < placeMatches.length) void selectPlace(placeMatches[i])
      else void selectSuggestion(addressMatches[i - placeMatches.length])
    } else if (e.key === "Escape") {
      setShowSuggestions(false)
    }
  }

  async function selectSuggestion(suggestion: Suggestion) {
    if (!suggestion.googlePlaceId) {
      chooseLocation(suggestion.location)
      return
    }
    onChange(suggestion.description)
    setShowSuggestions(false)
    setPicking(true)
    try {
      const res = await fetch(
        `/api/places/details?id=${encodeURIComponent(suggestion.googlePlaceId)}&session=${sessionRef.current}`
      )
      const data = (await res.json().catch(() => ({}))) as { location?: Location }
      if (res.ok && data.location) chooseLocation(data.location)
      else setNotCovered("Couldn't load that address. Please try again.")
    } catch {
      setNotCovered("Couldn't load that address. Please try again.")
    } finally {
      setPicking(false)
      sessionRef.current = ""
    }
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) return
    setGeoLoading(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&zoom=18`,
          { headers: { "User-Agent": "BlueStarCars/1.0 (bstcars.co)" } }
        )
          .then((r) => r.json())
          .then((data) => {
            setGeoLoading(false)
            const addr = data.address || {}
            const formattedAddress = data.display_name || ""

            chooseLocation({
              formattedAddress,
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              placeId: String(data.place_id || ""),
              postcode: addr.postcode || "",
              city: addr.city || addr.town || addr.village || "",
              country: addr.country || "United Kingdom",
            })
          })
          .catch(() => {
            setGeoLoading(false)
          })
      },
      () => {
        setGeoLoading(false)
      }
    )
  }

  function getIconForSuggestion(types: string[]) {
    if (types.some((t) => t.includes("airport")))
      return <Plane className="h-4 w-4 text-gray-400" />
    if (types.some((t) => t.includes("transit_station")))
      return <Train className="h-4 w-4 text-gray-400" />
    return <MapPin className="h-4 w-4 text-gray-400" />
  }

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      {label && (
        <label
          htmlFor={id}
          className="mb-1.5 block text-[13px] font-semibold text-[#4A5568]"
        >
          {label}
        </label>
      )}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <Input
          ref={inputRef}
          id={id}
          value={value}
          onChange={handleInputChange}
          onFocus={() => {
            setFocused(true)
            setShowSuggestions(true)
          }}
          onClick={() => {
            // Like a select: clicking shows the whole list; typing then filters it.
            setShowAll(true)
            setShowSuggestions(true)
          }}
          onBlur={() => setFocused(false)}
          onKeyDown={handleKeyDown}
          role={restricted ? "combobox" : undefined}
          aria-expanded={restricted ? showSuggestions : undefined}
          autoComplete="off"
          disabled={disabled || picking}
          placeholder={placeholder}
          className={cn("h-12 rounded-[10px] pl-10 text-[15px]", geoButton === "icon" ? "pr-[4.5rem]" : "pr-10")}
        />
        {value && (
          <button
            type="button"
            aria-label="Clear"
            onClick={() => {
              onChange("")
              setSuggestions([])
              setNotCovered(null)
            }}
            className={cn(
              "absolute top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600",
              geoButton === "icon" ? "right-11" : "right-3"
            )}
          >
            <X className="h-4 w-4" />
          </button>
        )}
        {geoButton === "icon" && restricted && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={toggleList}
            disabled={disabled || picking}
            aria-label="Show all places"
            title="Show all places"
            className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#1F4FD8] hover:bg-[#F4F6F9] disabled:opacity-50"
          >
            <ChevronDown className={cn("h-4 w-4 transition-transform", showSuggestions && showAll && "rotate-180")} />
          </button>
        )}
        {geoButton === "icon" && !restricted && (
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={geoLoading || disabled}
            aria-label="Use my location"
            title="Use my location"
            className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#1F4FD8] hover:bg-[#F4F6F9] disabled:opacity-50"
          >
            <Navigation className={cn("h-4 w-4", geoLoading && "animate-pulse")} />
          </button>
        )}
      </div>

      {!restricted && (
        <>
      {showSuggestions && value.length >= 3 && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-lg border border-[#E2E6EC] bg-white shadow-lg">
          {suggestions.map((s) => (
            <button
              key={s.placeId}
              type="button"
              onClick={() => void selectSuggestion(s)}
              className="flex w-full items-start gap-3 px-3 py-2.5 text-left transition-colors hover:bg-[#F4F6F9]"
            >
              <div className="mt-0.5">
                {getIconForSuggestion(s.types)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[#0F1B2D]">
                  {s.mainText}
                </p>
                <p className="truncate text-xs text-[#5B6577]">
                  {s.secondaryText}
                </p>
              </div>
            </button>
          ))}
          {usingGoogle && (
            <p className="border-t border-[#F4F6F9] px-3 py-1.5 text-right text-[11px] text-[#5B6577]">powered by Google</p>
          )}
        </div>
      )}

      {showSuggestions &&
        value.length >= 3 &&
        suggestions.length === 0 &&
        !loading && (
          <div className="absolute left-0 right-0 top-full z-50 mt-1 rounded-lg border border-[#E2E6EC] bg-white p-4 text-center shadow-lg">
            <p className="text-sm text-[#5B6577]">No locations found</p>
          </div>
        )}

        </>
      )}

      {restricted &&
        showSuggestions &&
        focused &&
        !disabled &&
        (enforced || showAll || optionCount > 0 || value.trim().length >= 3) && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-80 overflow-y-auto rounded-lg border border-[#E2E6EC] bg-white shadow-lg"
        >
          {listPlaces!.length === 0 ? (
            <p className="p-4 text-center text-sm text-[#5B6577]">No fixed-price journeys from this pick-up.</p>
          ) : (
            <>
              {placeMatches.length > 0 && (
                <p className="sticky top-0 bg-[#F4F6F9] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#5B6577]">
                  {enforced ? "Places with fixed prices" : "Airports & popular places"}
                </p>
              )}
              {placeMatches.map((p, i) => {
                const airport = placeAirport(p)
                return (
                  <button
                    key={`place-${p.label}`}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === i}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActiveIndex(i)}
                    onClick={() => void selectPlace(p)}
                    className={cn(
                      "flex w-full items-start gap-3 px-3 py-2.5 text-left transition-colors",
                      activeIndex === i ? "bg-[#EEF2FC]" : "hover:bg-[#F4F6F9]"
                    )}
                  >
                    <div className="mt-0.5">
                      {airport ? <Plane className="h-4 w-4 text-[#1F4FD8]" /> : <MapPin className="h-4 w-4 text-[#1F4FD8]" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#0F1B2D]">{airport ? airport.name : p.label}</p>
                      {!airport && <p className="truncate text-xs text-[#5B6577]">{p.areas.join(", ")}</p>}
                    </div>
                  </button>
                )
              })}

              {addressMatches.length > 0 && (
                <p className="sticky top-0 bg-[#F4F6F9] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#5B6577]">
                  {enforced ? "Addresses in these areas" : "Addresses"}
                </p>
              )}
              {addressMatches.map((s, j) => {
                const i = placeMatches.length + j
                return (
                  <button
                    key={s.placeId}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === i}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActiveIndex(i)}
                    onClick={() => void selectSuggestion(s)}
                    className={cn(
                      "flex w-full items-start gap-3 px-3 py-2.5 text-left transition-colors",
                      activeIndex === i ? "bg-[#EEF2FC]" : "hover:bg-[#F4F6F9]"
                    )}
                  >
                    <div className="mt-0.5">{getIconForSuggestion(s.types)}</div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#0F1B2D]">{s.mainText}</p>
                      <p className="truncate text-xs text-[#5B6577]">{s.secondaryText}</p>
                    </div>
                  </button>
                )
              })}

              {optionCount === 0 && !loading && (enforced || value.trim().length >= 3) && (
                <p className="p-4 text-center text-sm text-[#5B6577]">
                  {enforced
                    ? <>No covered place matches &ldquo;{value}&rdquo;. Clear the box to see every place we cover.</>
                    : <>No locations found for &ldquo;{value}&rdquo;.</>}
                </p>
              )}
              {loading && value.trim().length >= 3 && (
                <p className="px-3 py-2 text-xs text-[#5B6577]">Searching addresses…</p>
              )}
            </>
          )}
        </div>
      )}

      {notCovered && <p className="mt-1.5 text-xs font-medium text-[#C53030]">{notCovered}</p>}

      {geoButton === "link" && (
      <button
        type="button"
        onClick={handleUseMyLocation}
        disabled={geoLoading}
        className="mt-2 flex items-center gap-1.5 text-sm font-medium text-[#1F4FD8] hover:text-[#1F4FD8]/80 disabled:opacity-50"
      >
        <Navigation className="h-3.5 w-3.5" />
        {geoLoading ? "Locating..." : "Use My Location"}
      </button>
      )}
    </div>
  )
}
