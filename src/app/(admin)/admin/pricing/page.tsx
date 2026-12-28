"use client"

import { useState, useMemo, useEffect } from "react"
import { Settings, Save, Calculator, Car, Route, Sparkles, Percent } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { VEHICLE_TYPES } from "@/constants"
import { RouteFaresEditor } from "@/components/admin/RouteFaresEditor"
import { ExtrasPricingEditor } from "@/components/admin/ExtrasPricingEditor"
import {
  DEFAULT_PRICING_SETTINGS,
  getPricingSettings,
  savePricingSettings,
} from "@/lib/services/pricing-settings-service"
import {
  DEFAULT_VEHICLE_RATES,
  getVehicleRates,
  saveVehicleRates,
  type VehicleRate,
} from "@/lib/services/vehicle-service"

interface Surcharges {
  night: number
  weekend: number
  peak: number
  airport: number
  congestion: number
}

interface CommissionSettings {
  percent: number
  flatFee: number
}

type RateField = "baseFare" | "perMile" | "perMinute" | "minimumFare"

type Tab = "routes" | "rates" | "extras" | "commission"
const TABS: { id: Tab; label: string; hint: string; icon: typeof Route }[] = [
  { id: "routes", label: "Fixed route fares", hint: "Zone-to-zone prices", icon: Route },
  { id: "rates", label: "Per-mile rates", hint: "When no fixed fare", icon: Car },
  { id: "extras", label: "Extras & charges", hint: "Airport, parking, surcharges", icon: Sparkles },
  { id: "commission", label: "Commission", hint: "Platform share", icon: Percent },
]

/** Make sure every car type has a row, keeping saved values (and booking fees) as they are. */
function withAllVehicleTypes(saved: VehicleRate[] | null): VehicleRate[] {
  const list = saved && saved.length > 0 ? saved : DEFAULT_VEHICLE_RATES
  const byType = new Map(list.map((r) => [r.vehicleType, r]))
  const merged = VEHICLE_TYPES.map((vt) => {
    const existing = byType.get(vt.value)
    if (existing) return existing
    return DEFAULT_VEHICLE_RATES.find((d) => d.vehicleType === vt.value) ?? {
      vehicleType: vt.value,
      label: vt.label,
      baseFare: 0,
      perMile: 0,
      perMinute: 0,
      minimumFare: 0,
      bookingFee: 0,
    }
  })
  // Keep any saved rows for car types not in the list above.
  for (const r of list) if (!merged.some((m) => m.vehicleType === r.vehicleType)) merged.push(r)
  return merged
}

export default function AdminPricingPage() {
  const [commission, setCommission] = useState<CommissionSettings>(DEFAULT_PRICING_SETTINGS.commission)
  const [surcharges, setSurcharges] = useState<Surcharges>(DEFAULT_PRICING_SETTINGS.surcharges)
  const [rates, setRates] = useState<VehicleRate[]>(() => withAllVehicleTypes(null))
  const [minimumFare, setMinimumFare] = useState(DEFAULT_PRICING_SETTINGS.globalMinimumFare)
  const [loading, setLoading] = useState(true)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [tab, setTab] = useState<Tab>("routes")

  useEffect(() => {
    let cancelled = false
    Promise.all([
      getPricingSettings(),
      getVehicleRates().catch((err) => {
        console.error("Could not load vehicle rates", err)
        return null
      }),
    ]).then(([settings, savedRates]) => {
      if (cancelled) return
      setCommission(settings.commission)
      setSurcharges(settings.surcharges)
      setMinimumFare(settings.globalMinimumFare)
      setRates(withAllVehicleTypes(savedRates))
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // Any edit marks the page as having unsaved changes.
  function edit<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v)
      setDirty(true)
      setStatus(null)
    }
  }
  const editCommission = edit(setCommission)
  const editMinimumFare = edit(setMinimumFare)

  function updateRate(vehicleType: string, field: RateField, value: number) {
    setRates((prev) => prev.map((r) => (r.vehicleType === vehicleType ? { ...r, [field]: value } : r)))
    setDirty(true)
    setStatus(null)
  }

  const vehiclePricing = useMemo(
    () => Object.fromEntries(rates.map((r) => [r.vehicleType, r])) as Record<string, VehicleRate>,
    [rates]
  )

  const [previewDistance, setPreviewDistance] = useState("")
  const [previewVehicle, setPreviewVehicle] = useState("saloon")

  const previewEstimate = useMemo(() => {
    const dist = parseFloat(previewDistance)
    if (isNaN(dist) || dist <= 0) return null
    const vp = vehiclePricing[previewVehicle]
    if (!vp) return null
    // Same sum the quotes page uses: base + miles × rate + minutes × rate + booking fee, at least the minimum.
    const base = vp.baseFare
    const distanceCharge = dist * vp.perMile
    const timeCharge = dist * 3 * vp.perMinute
    const bookingFee = vp.bookingFee ?? 0
    const raw = base + distanceCharge + timeCharge + bookingFee
    const total = Math.max(raw, vp.minimumFare)
    const minimumApplied = total > raw
    const commissionAmount = total * (commission.percent / 100) + commission.flatFee
    return { base, distanceCharge, timeCharge, bookingFee, total, minimumApplied, commissionAmount }
  }, [previewDistance, previewVehicle, vehiclePricing, commission])

  async function handleSave() {
    setSaving(true)
    setStatus(null)
    try {
      const clean = (n: number) => (Number.isFinite(n) && n >= 0 ? n : 0)
      await Promise.all([
        savePricingSettings({ commission, surcharges, globalMinimumFare: minimumFare }),
        saveVehicleRates(
          rates.map((r) => ({
            ...r,
            baseFare: clean(r.baseFare),
            perMile: clean(r.perMile),
            perMinute: clean(r.perMinute),
            minimumFare: clean(r.minimumFare),
          }))
        ),
      ])
      setDirty(false)
      setStatus({ ok: true, text: "Saved. Your changes are stored and will still be here after a refresh." })
    } catch (err) {
      console.error(err)
      setStatus({ ok: false, text: "Could not save. Check your connection and admin login, then try again." })
    } finally {
      setSaving(false)
    }
  }

  const pageSave = tab === "rates" || tab === "commission"

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1B2D]">Pricing</h1>
          <p className="text-sm text-[#5B6577]">
            Customers get the fixed route fare when one exists, otherwise the per-mile rate, plus any extras and charges.
          </p>
        </div>
        {pageSave && (
          <Button
            onClick={handleSave}
            disabled={loading || saving || !dirty}
            className="bg-[#1F4FD8] text-white hover:bg-[#1F4FD8]/90"
          >
            <Save className="mr-1.5 h-4 w-4" />
            {loading ? "Loading..." : saving ? "Saving..." : dirty ? "Save changes" : "Saved"}
          </Button>
        )}
      </div>

      <div role="tablist" aria-label="Pricing sections" className="grid grid-cols-2 gap-2 rounded-2xl bg-[#EEF1F5] p-1.5 lg:grid-cols-4">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "flex items-center gap-3 rounded-xl px-4 py-3 text-left transition-all",
              tab === t.id ? "bg-white shadow-sm ring-1 ring-[#E2E6EC]" : "hover:bg-white/60"
            )}
          >
            <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", tab === t.id ? "bg-[#1F4FD8] text-white" : "bg-white text-[#1F4FD8]")}>
              <t.icon className="h-4.5 w-4.5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-[#0F1B2D]">{t.label}</span>
              <span className="block truncate text-xs text-[#5B6577]">{t.hint}</span>
            </span>
          </button>
        ))}
      </div>

      {status && pageSave && (
        <p role="status" className={cn("rounded-lg px-3 py-2 text-sm", status.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700")}>
          {status.text}
        </p>
      )}

      {tab === "routes" && <RouteFaresEditor />}

      {tab === "extras" && <ExtrasPricingEditor />}

      {tab === "commission" && (
        <div className="max-w-xl rounded-xl border border-[#E2E6EC] bg-white p-6">
          <div className="mb-4 flex items-center gap-2">
            <Settings className="h-5 w-5 text-[#0F1B2D]" />
            <h3 className="text-base font-bold text-[#0F1B2D]">Platform commission</h3>
          </div>
          <p className="-mt-2 mb-4 text-xs text-[#5B6577]">The platform&apos;s share of each booking. It is not added to the customer&apos;s price.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#0F1B2D]">Commission (%)</label>
              <Input
                type="number"
                value={commission.percent}
                onChange={(e) => editCommission({ ...commission, percent: Number(e.target.value) })}
                className="h-9"
                min={0}
                max={50}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#0F1B2D]">Flat fee per booking (£)</label>
              <Input
                type="number"
                value={commission.flatFee}
                onChange={(e) => editCommission({ ...commission, flatFee: Number(e.target.value) })}
                className="h-9"
                min={0}
                step={0.25}
              />
            </div>
          </div>
        </div>
      )}

      {tab === "rates" && (
      <>
      {/* Vehicle Base Pricing */}
      <div className="rounded-xl border border-[#E2E6EC] bg-white p-6">
        <div className="mb-4 flex items-center gap-2">
          <Car className="h-5 w-5 text-[#0F1B2D]" />
          <h3 className="text-base font-bold text-[#0F1B2D]">Per-mile rates by car type</h3>
        </div>
        <p className="-mt-2 mb-4 text-xs text-[#5B6577]">
          These are the per-mile rates customers are charged outside the fixed London routes (same as Vehicles &amp; Rates).
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E6EC] bg-[#F4F6F9]">
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#5B6577]">Vehicle Type</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#5B6577]">Base Fare (£)</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#5B6577]">Per Mile (£)</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#5B6577]">Per Minute (£)</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#5B6577]">Min Fare (£)</th>
              </tr>
            </thead>
            <tbody>
              {VEHICLE_TYPES.map((vt) => {
                const vp = vehiclePricing[vt.value]
                if (!vp) return null
                return (
                  <tr key={vt.value} className="border-b border-[#F4F6F9] last:border-0 hover:bg-[#F4F6F9]/50">
                    <td className="px-4 py-3 font-medium text-[#0F1B2D]">
                      <span className="mr-2">{vt.icon}</span>
                      {vt.label}
                    </td>
                    {(["baseFare", "perMile", "perMinute", "minimumFare"] as const).map((field) => (
                      <td key={field} className="px-4 py-3">
                        <Input
                          type="number"
                          value={vp[field]}
                          onChange={(e) => updateRate(vt.value, field, Number(e.target.value))}
                          className="h-8 w-24 text-sm"
                          min={0}
                          step={0.1}
                        />
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center gap-2 border-t border-[#F4F6F9] pt-4">
          <span className="text-sm font-medium text-[#0F1B2D]">Global Minimum Fare: £</span>
          <Input
            type="number"
            value={minimumFare}
            onChange={(e) => editMinimumFare(Number(e.target.value))}
            className="h-8 w-24 text-sm"
            min={0}
          />
        </div>
      </div>

      {/* Pricing Preview */}
      <div className="rounded-xl border border-[#E2E6EC] bg-white p-6">
        <div className="mb-4 flex items-center gap-2">
          <Calculator className="h-5 w-5 text-[#1F4FD8]" />
          <h3 className="text-base font-bold text-[#0F1B2D]">Try a price</h3>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex-1 min-w-[200px]">
            <label className="mb-1.5 block text-sm font-medium text-[#0F1B2D]">Distance (miles)</label>
            <Input
              type="number"
              value={previewDistance}
              onChange={(e) => setPreviewDistance(e.target.value)}
              placeholder="e.g. 15"
              className="h-9"
              min={0}
            />
          </div>
          <div className="min-w-[180px]">
            <label className="mb-1.5 block text-sm font-medium text-[#0F1B2D]">Vehicle Type</label>
            <select
              value={previewVehicle}
              onChange={(e) => setPreviewVehicle(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#E2E6EC] bg-white px-3 text-sm text-[#0F1B2D] outline-none focus:border-[#1F4FD8]"
            >
              {VEHICLE_TYPES.map((v) => (
                <option key={v.value} value={v.value}>{v.label}</option>
              ))}
            </select>
          </div>
        </div>
        {previewEstimate && (
          <div className="mt-4 rounded-lg bg-[#F4F6F9] p-4">
            <h4 className="mb-3 text-sm font-bold text-[#0F1B2D]">Estimated Price Breakdown</h4>
            <div className="grid gap-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#5B6577]">Base Fare</span>
                <span className="text-[#0F1B2D]">£{previewEstimate.base.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5B6577]">Distance ({previewDistance} miles)</span>
                <span className="text-[#0F1B2D]">£{previewEstimate.distanceCharge.toFixed(2)}</span>
              </div>
              {previewEstimate.timeCharge > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#5B6577]">Time estimate</span>
                  <span className="text-[#0F1B2D]">£{previewEstimate.timeCharge.toFixed(2)}</span>
                </div>
              )}
              {previewEstimate.bookingFee > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#5B6577]">Booking fee</span>
                  <span className="text-[#0F1B2D]">£{previewEstimate.bookingFee.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#E2E6EC] pt-2">
                <span className="font-bold text-[#0F1B2D]">Customer pays (before extras &amp; VAT)</span>
                <span className="text-lg font-bold text-[#1F4FD8]">£{previewEstimate.total.toFixed(2)}</span>
              </div>
              {previewEstimate.minimumApplied && (
                <p className="text-xs text-amber-700">Minimum fare applied.</p>
              )}
              <div className="flex justify-between text-xs">
                <span className="text-[#5B6577]">Of which platform commission ({commission.percent}% + £{commission.flatFee.toFixed(2)})</span>
                <span className="text-[#5B6577]">£{previewEstimate.commissionAmount.toFixed(2)}</span>
              </div>
            </div>
          </div>
        )}
        {!previewEstimate && (
          <p className="mt-3 text-sm text-[#5B6577]">Enter a distance to see an estimated price breakdown.</p>
        )}
      </div>
      </>
      )}
    </div>
  )
}
