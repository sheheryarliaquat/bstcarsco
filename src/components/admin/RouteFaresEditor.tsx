"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowLeftRight, CheckCircle, ChevronLeft, ChevronRight, Download, FileSpreadsheet, Plus, Route, Save, Search, Trash2, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { VEHICLE_TYPES, UK_AIRPORTS } from "@/constants"
import {
  findRouteFare,
  getRouteFares,
  newRouteFareId,
  parseAreas,
  saveRouteFares,
} from "@/lib/services/route-fare-service"
import {
  isPricingWorkbook,
  mergeRouteFares,
  parsePricingWorkbook,
  parseRouteFareWorkbook,
  type MileageRate,
} from "@/lib/services/route-fare-import"
import { downloadPricingWorkbook } from "@/lib/services/pricing-workbook-export"
import { DEFAULT_VEHICLE_RATES, getVehicleRates, saveVehicleRates } from "@/lib/services/vehicle-service"
import type { Location, RouteFare, VehicleType } from "@/types"

const UK_POSTCODE_IN_TEXT = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i

function emptyDraft() {
  return {
    fromLabel: "",
    fromAreas: "",
    toLabel: "",
    toAreas: "",
    bothWays: true,
    prices: {} as Partial<Record<VehicleType, string>>,
  }
}

/** Turn free text ("10 Downing St, SW1A 2AA" or "LHR") into a Location we can test against routes. */
function textToLocation(text: string): Location {
  const postcode = text.match(UK_POSTCODE_IN_TEXT)?.[1]?.toUpperCase() ?? ""
  const code = text.trim().toUpperCase()
  const airport = UK_AIRPORTS.find((a) => a.code === code)
  return {
    formattedAddress: airport ? `${airport.name} (${airport.code})` : text,
    postcode: airport ? `${airport.postcode} 1AA` : postcode,
    city: "",
    country: "UK",
    latitude: 0,
    longitude: 0,
    placeId: "",
  }
}

const PAGE_SIZE = 25
const FILTER_AIRPORTS = ["LHR", "LGW", "STN", "LTN", "LCY"]

function toPrice(v: string | undefined): number | undefined {
  if (v === undefined || v.trim() === "") return undefined
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined
}

export function RouteFaresEditor() {
  const [routes, setRoutes] = useState<RouteFare[]>([])
  const [loading, setLoading] = useState(true)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [airportFilter, setAirportFilter] = useState<string | null>(null)
  const [showInactive, setShowInactive] = useState(true)
  const [page, setPage] = useState(0)
  const [showImport, setShowImport] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [draft, setDraft] = useState(emptyDraft)
  const [testFrom, setTestFrom] = useState("")
  const [testTo, setTestTo] = useState("")
  const [importType, setImportType] = useState<VehicleType>("saloon")
  const [importing, setImporting] = useState(false)
  // Per-mile rates from an all-in-one workbook, saved together with the route fares.
  const [pendingRates, setPendingRates] = useState<MileageRate[] | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [importNote, setImportNote] = useState<{ ok: boolean; text: string } | null>(null)

  async function importWorkbook(file: File) {
    setImporting(true)
    setImportNote(null)
    try {
      // Loaded on demand so the spreadsheet reader isn't in every admin page.
      const { default: readExcelFile } = await import("read-excel-file/browser")
      const sheets = await readExcelFile(file)
      const workbook = sheets.map((s) => ({ sheet: s.sheet, data: s.data as unknown[][] }))
      if (isPricingWorkbook(workbook)) {
        // All-in-one workbook: every car type's fares (+ per-mile rates) replace what is here.
        const all = parsePricingWorkbook(workbook, newRouteFareId)
        setRoutes(all.routes)
        setPendingRates(all.rates)
        setDirty(true)
        setImportNote({
          ok: true,
          text:
            `Read ${all.prices} prices for ${all.vehicleTypes.length} car types (${all.routes.length} routes, ${all.zones} zones)` +
            (all.rates ? ` and per-mile rates for ${all.rates.length} car types` : "") +
            `. These replace all current fixed fares${all.rates ? " and per-mile rates" : ""} when you click "Save route fares".` +
            (all.warnings.length ? ` Note: ${all.warnings.join(" ")}` : ""),
        })
        return
      }
      const result = parseRouteFareWorkbook(
        sheets.map((s) => ({ sheet: s.sheet, data: s.data as unknown[][] })),
        importType,
        newRouteFareId
      )
      const label = VEHICLE_TYPES.find((v) => v.value === importType)?.label ?? importType
      setRoutes((rs) => mergeRouteFares(rs, result.routes, importType))
      setDirty(true)
      setImportNote({
        ok: true,
        text:
          `Imported ${result.prices} prices across ${result.zones} zones as ${result.routes.length} routes for ${label}. ` +
          `Click "Save route fares" to upload them.` +
          (result.warnings.length ? ` Note: ${result.warnings.join(" ")}` : ""),
      })
    } catch (err) {
      console.error(err)
      setImportNote({
        ok: false,
        text: err instanceof Error ? `Could not import: ${err.message}` : "Could not read that file. Use an .xlsx workbook.",
      })
    } finally {
      setImporting(false)
    }
  }

  useEffect(() => {
    getRouteFares()
      .then(setRoutes)
      .finally(() => setLoading(false))
  }, [])

  // Every word typed must match somewhere in the route ("ec heathrow", "sw lgw").
  const filtered = useMemo(() => {
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return routes.filter((r) => {
      if (!showInactive && !r.active) return false
      if (airportFilter && !r.fromAreas.includes(airportFilter) && !r.toAreas.includes(airportFilter)) return false
      if (words.length === 0) return true
      const text = [r.fromLabel, r.toLabel, ...r.fromAreas, ...r.toAreas].join(" ").toLowerCase()
      return words.every((w) => text.includes(w))
    })
  }, [routes, search, airportFilter, showInactive])
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const visible = filtered.slice(currentPage * PAGE_SIZE, currentPage * PAGE_SIZE + PAGE_SIZE)
  const activeCount = routes.filter((r) => r.active).length

  const testResults = useMemo(() => {
    if (!testFrom.trim() || !testTo.trim()) return null
    const pickup = textToLocation(testFrom)
    const dest = textToLocation(testTo)
    return VEHICLE_TYPES.map((vt) => {
      const hit = findRouteFare(routes, pickup, dest, vt.value)
      return { label: vt.label, price: hit?.price, route: hit?.route }
    })
  }, [routes, testFrom, testTo])

  function patchRoute(id: string, patch: Partial<RouteFare>) {
    setRoutes((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))
    setDirty(true)
  }

  function setRoutePrice(route: RouteFare, type: VehicleType, value: string) {
    const prices = { ...route.prices }
    const n = toPrice(value)
    if (n === undefined) delete prices[type]
    else prices[type] = n
    patchRoute(route.id, { prices })
  }

  function removeRoute(id: string) {
    setRoutes((rs) => rs.filter((r) => r.id !== id))
    setDirty(true)
  }

  const draftValid =
    draft.fromLabel.trim() &&
    parseAreas(draft.fromAreas).length > 0 &&
    draft.toLabel.trim() &&
    parseAreas(draft.toAreas).length > 0 &&
    Object.values(draft.prices).some((v) => toPrice(v) !== undefined)

  function addRoute() {
    if (!draftValid) return
    const prices: Partial<Record<VehicleType, number>> = {}
    for (const [k, v] of Object.entries(draft.prices)) {
      const n = toPrice(v)
      if (n !== undefined) prices[k as VehicleType] = n
    }
    setRoutes((rs) => [
      ...rs,
      {
        id: newRouteFareId(),
        fromLabel: draft.fromLabel.trim(),
        fromAreas: parseAreas(draft.fromAreas),
        toLabel: draft.toLabel.trim(),
        toAreas: parseAreas(draft.toAreas),
        bothWays: draft.bothWays,
        active: true,
        prices,
      },
    ])
    setDraft(emptyDraft())
    setDirty(true)
  }

  async function download() {
    setDownloading(true)
    try {
      const rates = pendingRates ?? (await getVehicleRates().catch(() => null)) ?? DEFAULT_VEHICLE_RATES
      await downloadPricingWorkbook(routes, rates)
    } catch (err) {
      console.error(err)
      setImportNote({ ok: false, text: "Could not create the spreadsheet. Please try again." })
    } finally {
      setDownloading(false)
    }
  }

  async function save() {
    setSaving(true)
    setStatus(null)
    try {
      await saveRouteFares(routes)
      if (pendingRates) {
        await saveVehicleRates(pendingRates)
        setPendingRates(null)
      }
      setDirty(false)
      setStatus(
        pendingRates
          ? "Saved route fares and per-mile rates. Customers now see these prices."
          : "Saved. Customers now see these fares."
      )
    } catch (err) {
      console.error(err)
      setStatus("Could not save to the server. Check your connection and admin access, then try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border border-[#E2E6EC] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E6EC] p-5">
        <div className="flex items-center gap-2">
          <Route className="h-5 w-5 text-[#1F4FD8]" />
          <div>
            <h3 className="text-base font-bold text-[#0F1B2D]">Fixed route fares</h3>
            <p className="text-xs text-[#5B6577]">
              Set a fixed price from one point to another for each car type. Journeys that match a route use this
              price; all others use the mileage rates.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowImport((v) => !v)}
            className="h-9"
          >
            <FileSpreadsheet className="mr-1.5 h-4 w-4 text-[#1E6B44]" />
            Import / export
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowAdd((v) => !v)}
            className="h-9"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add route
          </Button>
          <Button
            onClick={save}
            disabled={!dirty || saving}
            className="bg-[#1F4FD8] text-white hover:bg-[#1F4FD8]/90"
          >
            <Save className="mr-1.5 h-4 w-4" />
            {saving ? "Saving..." : dirty ? "Save route fares" : "Saved"}
          </Button>
        </div>
      </div>

      {showImport && (
      <div className="flex flex-wrap items-end gap-3 border-b border-[#E2E6EC] bg-[#F4F6F9] px-5 py-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#0F1B2D]">
            <FileSpreadsheet className="h-4 w-4 text-[#1E6B44]" /> Import from a spreadsheet
          </p>
          <p className="text-xs text-[#5B6577]">
            Best: one pricing workbook with every car type (&ldquo;Route Fares&rdquo;, &ldquo;Postcodes&rdquo;,
            &ldquo;Per Mile Rates&rdquo;) — it replaces all prices. Use &ldquo;Download current prices&rdquo; to get it,
            edit it in Excel and upload it again. Single-car-type files (&ldquo;Rate List&rdquo;) still work with
            &ldquo;Prices are for&rdquo;.
          </p>
        </div>
        <label className="text-xs font-medium text-[#0F1B2D]">
          Prices are for
          <select
            value={importType}
            onChange={(e) => setImportType(e.target.value as VehicleType)}
            className="mt-1 block h-9 rounded-md border border-[#E2E6EC] bg-white px-2 text-sm"
          >
            {VEHICLE_TYPES.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          variant="outline"
          onClick={download}
          disabled={downloading || loading}
          className="h-9 border-[#1E6B44] text-[#1E6B44] hover:bg-[#1E6B44]/5"
        >
          <Download className="mr-1.5 h-4 w-4" />
          {downloading ? "Preparing..." : "Download current prices"}
        </Button>
        <label
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-[#1E6B44] px-3 text-sm font-semibold text-white hover:bg-[#1E6B44]/90",
            (importing || loading) && "pointer-events-none opacity-60"
          )}
        >
          <FileSpreadsheet className="h-4 w-4" />
          {importing ? "Reading..." : "Choose .xlsx file"}
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ""
              if (file) importWorkbook(file)
            }}
          />
        </label>
      </div>
      )}

      {importNote && (
        <p
          role="status"
          className={cn(
            "mx-5 mt-4 rounded-lg px-3 py-2 text-sm",
            importNote.ok ? "bg-[#E7EEFF] text-[#0F1B2D]" : "bg-red-50 text-red-700"
          )}
        >
          {importNote.text}
        </p>
      )}

      {status && (
        <p
          role="status"
          className={cn(
            "mx-5 mt-4 rounded-lg px-3 py-2 text-sm",
            status.startsWith("Saved") ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
          )}
        >
          {status}
        </p>
      )}

      <div className="space-y-3 px-5 pt-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-[#5B6577]" />
          <Input
            aria-label="Search routes"
            placeholder="Search by place, postcode or airport, e.g. City Heathrow, SW, LGW"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(0)
            }}
            className="h-12 rounded-xl pl-11 pr-10 text-base"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearch("")
                setPage(0)
              }}
              className="absolute right-3 top-3.5 text-[#5B6577] hover:text-[#0F1B2D]"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#5B6577]">Airport:</span>
          {[null, ...FILTER_AIRPORTS].map((code) => (
            <button
              key={code ?? "all"}
              type="button"
              onClick={() => {
                setAirportFilter(code)
                setPage(0)
              }}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold ring-1 transition-colors",
                airportFilter === code
                  ? "bg-[#1F4FD8] text-white ring-[#1F4FD8]"
                  : "bg-white text-[#0F1B2D] ring-[#E2E6EC] hover:bg-[#F4F6F9]"
              )}
            >
              {code ?? "All"}
            </button>
          ))}
          <label className="ml-auto flex items-center gap-2 text-xs text-[#0F1B2D]">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => {
                setShowInactive(e.target.checked)
                setPage(0)
              }}
              className="h-4 w-4 accent-[#1F4FD8]"
            />
            Show switched-off routes
          </label>
        </div>
        <p className="text-xs text-[#5B6577]">
          {loading
            ? "Loading..."
            : `Showing ${filtered.length === 0 ? 0 : currentPage * PAGE_SIZE + 1}–${Math.min((currentPage + 1) * PAGE_SIZE, filtered.length)} of ${filtered.length} matching routes · ${routes.length} routes in total, ${activeCount} switched on`}
        </p>
      </div>

      <div className="mt-3 max-h-[70vh] overflow-auto border-y border-[#E2E6EC]">
        <table className="w-full min-w-[1100px] text-left text-sm">
          <thead>
            <tr className="sticky top-0 z-10 border-b border-[#E2E6EC] bg-[#F4F6F9] text-xs font-semibold uppercase tracking-wider text-[#5B6577]">
              <th className="px-4 py-3">From</th>
              <th className="px-3 py-3">To</th>
              {VEHICLE_TYPES.map((vt) => (
                <th key={vt.value} className="px-2 py-3 whitespace-nowrap">
                  {vt.label} £
                </th>
              ))}
              <th className="px-2 py-3">Both ways</th>
              <th className="px-2 py-3">On</th>
              <th className="px-2 py-3">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={VEHICLE_TYPES.length + 5} className="px-4 py-6 text-center text-[#5B6577]">
                  Loading route fares...
                </td>
              </tr>
            )}
            {!loading && visible.length === 0 && (
              <tr>
                <td colSpan={VEHICLE_TYPES.length + 5} className="px-4 py-6 text-center text-[#5B6577]">
                  {routes.length === 0
                    ? "No fixed routes yet. Add your first route below, e.g. Central London to Heathrow."
                    : "No routes match your search."}
                </td>
              </tr>
            )}
            {visible.map((r, i) => (
              <tr key={r.id} className={cn("border-b border-[#F4F6F9] align-top hover:bg-[#EEF2FC]/40", i % 2 === 1 && "bg-[#FAFBFC]", !r.active && "opacity-60")}>
                <td className="px-4 py-2">
                  <Input
                    aria-label="From name"
                    value={r.fromLabel}
                    onChange={(e) => patchRoute(r.id, { fromLabel: e.target.value })}
                    className="h-8 w-40 font-medium"
                  />
                  <Input
                    aria-label="From areas"
                    value={r.fromAreas.join(", ")}
                    onChange={(e) => patchRoute(r.id, { fromAreas: parseAreas(e.target.value) })}
                    className="mt-1 h-7 w-40 text-xs text-[#5B6577]"
                  />
                </td>
                <td className="px-3 py-2">
                  <Input
                    aria-label="To name"
                    value={r.toLabel}
                    onChange={(e) => patchRoute(r.id, { toLabel: e.target.value })}
                    className="h-8 w-36 font-medium"
                  />
                  <Input
                    aria-label="To areas"
                    value={r.toAreas.join(", ")}
                    onChange={(e) => patchRoute(r.id, { toAreas: parseAreas(e.target.value) })}
                    className="mt-1 h-7 w-36 text-xs text-[#5B6577]"
                  />
                </td>
                {VEHICLE_TYPES.map((vt) => (
                  <td key={vt.value} className="px-2 py-2">
                    <Input
                      aria-label={`${vt.label} fare`}
                      type="number"
                      min={0}
                      step={1}
                      key={`${vt.value}-${r.prices[vt.value] ?? ""}`}
                      defaultValue={r.prices[vt.value] ?? ""}
                      onBlur={(e) => setRoutePrice(r, vt.value, e.target.value)}
                      placeholder="—"
                      className="h-8 w-20"
                    />
                  </td>
                ))}
                <td className="px-2 py-3">
                  <input
                    type="checkbox"
                    aria-label="Same fare both directions"
                    checked={r.bothWays}
                    onChange={(e) => patchRoute(r.id, { bothWays: e.target.checked })}
                    className="h-4 w-4 accent-[#1F4FD8]"
                  />
                </td>
                <td className="px-2 py-3">
                  <input
                    type="checkbox"
                    aria-label="Route active"
                    checked={r.active}
                    onChange={(e) => patchRoute(r.id, { active: e.target.checked })}
                    className="h-4 w-4 accent-[#1F4FD8]"
                  />
                </td>
                <td className="px-2 py-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove route ${r.fromLabel} to ${r.toLabel}`}
                    onClick={() => removeRoute(r.id)}
                  >
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-between gap-3 px-5 py-3">
          <Button variant="outline" size="sm" onClick={() => setPage(Math.max(0, currentPage - 1))} disabled={currentPage === 0}>
            <ChevronLeft className="mr-1 h-4 w-4" /> Previous
          </Button>
          <span className="text-xs text-[#5B6577]">
            Page {currentPage + 1} of {pageCount}
          </span>
          <Button variant="outline" size="sm" onClick={() => setPage(Math.min(pageCount - 1, currentPage + 1))} disabled={currentPage >= pageCount - 1}>
            Next <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      )}

      <div className={cn("grid gap-6 border-t border-[#E2E6EC] p-5", showAdd && "lg:grid-cols-[2fr_1fr]")}>
        {showAdd && (
        <div>
          <h4 className="mb-3 text-sm font-bold text-[#0F1B2D]">Add a route</h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-[#0F1B2D]">
              From (name)
              <Input
                value={draft.fromLabel}
                onChange={(e) => setDraft({ ...draft, fromLabel: e.target.value })}
                placeholder="Central London"
                className="mt-1 h-9"
              />
            </label>
            <label className="text-xs font-medium text-[#0F1B2D]">
              To (name)
              <Input
                value={draft.toLabel}
                onChange={(e) => setDraft({ ...draft, toLabel: e.target.value })}
                placeholder="Heathrow Airport"
                className="mt-1 h-9"
              />
            </label>
            <label className="text-xs font-medium text-[#0F1B2D]">
              From areas: postcodes, towns or airport codes
              <Input
                value={draft.fromAreas}
                onChange={(e) => setDraft({ ...draft, fromAreas: e.target.value })}
                placeholder="SW1, W1, WC1, WC2, EC"
                className="mt-1 h-9"
              />
            </label>
            <label className="text-xs font-medium text-[#0F1B2D]">
              To areas
              <Input
                value={draft.toAreas}
                onChange={(e) => setDraft({ ...draft, toAreas: e.target.value })}
                placeholder="LHR"
                className="mt-1 h-9"
              />
            </label>
          </div>
          <p className="mt-2 text-xs text-[#5B6577]">
            Airport codes: {UK_AIRPORTS.map((a) => a.code).join(", ")}. &ldquo;SW1&rdquo; covers SW1A, SW1P etc.
            &ldquo;RG&rdquo; covers the whole RG area.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {VEHICLE_TYPES.map((vt) => (
              <label key={vt.value} className="text-xs font-medium text-[#0F1B2D]">
                {vt.label} £
                <Input
                  type="number"
                  min={0}
                  value={draft.prices[vt.value] ?? ""}
                  onChange={(e) => setDraft({ ...draft, prices: { ...draft.prices, [vt.value]: e.target.value } })}
                  className="mt-1 h-9"
                />
              </label>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-[#0F1B2D]">
              <input
                type="checkbox"
                checked={draft.bothWays}
                onChange={(e) => setDraft({ ...draft, bothWays: e.target.checked })}
                className="h-4 w-4 accent-[#1F4FD8]"
              />
              <ArrowLeftRight className="h-4 w-4" /> Same fare in both directions
            </label>
            <Button onClick={addRoute} disabled={!draftValid} className="bg-[#0F1B2D] text-white hover:bg-[#0F1B2D]/90">
              <Plus className="mr-1.5 h-4 w-4" /> Add route
            </Button>
          </div>
        </div>
        )}

        <div className="rounded-lg bg-[#F4F6F9] p-4">
          <h4 className="mb-3 text-sm font-bold text-[#0F1B2D]">Check a fare</h4>
          <div className={cn("gap-2", showAdd ? "space-y-2" : "grid sm:grid-cols-2")}>
            <Input
              aria-label="Test pick-up"
              value={testFrom}
              onChange={(e) => setTestFrom(e.target.value)}
              placeholder="Pick-up, e.g. SW1A 2AA"
              className="h-9 bg-white"
            />
            <Input
              aria-label="Test drop-off"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="Drop-off, e.g. LHR"
              className="h-9 bg-white"
            />
          </div>
          {testResults && (
            <ul className="mt-3 space-y-1 text-sm">
              {testResults.map((t) => (
                <li key={t.label} className="flex justify-between gap-2">
                  <span className="text-[#5B6577]">{t.label}</span>
                  {t.price !== undefined ? (
                    <span className="flex items-center gap-1 font-semibold text-[#0F1B2D]">
                      <CheckCircle className="h-3.5 w-3.5 text-green-600" />£{t.price.toFixed(2)}
                    </span>
                  ) : (
                    <span className="text-xs text-[#5B6577]">mileage rate</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {dirty && <p className="mt-3 text-xs text-amber-700">Unsaved changes are included in this check.</p>}
        </div>
      </div>
    </div>
  )
}
