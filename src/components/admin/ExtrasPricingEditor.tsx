"use client"

import { useEffect, useState, type ReactNode } from "react"
import { CalendarDays, Clock, Landmark, Moon, ParkingCircle, Plane, Save, UserCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  CHARGE_AIRPORTS,
  DEFAULT_EXTRAS_PRICING,
  getExtrasPricing,
  saveExtrasPricing,
} from "@/lib/services/extras-service"
import type { BookingExtrasPricing } from "@/types"

type NumberKey = {
  [K in keyof BookingExtrasPricing]: BookingExtrasPricing[K] extends number ? K : never
}[keyof BookingExtrasPricing]

const HOURS = Array.from({ length: 24 }, (_, h) => h)
const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`

function Section({ icon: Icon, title, hint, children }: { icon: typeof Plane; title: string; hint: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-[#E2E6EC] bg-white p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EEF2FC]">
          <Icon className="h-4.5 w-4.5 text-[#1F4FD8]" />
        </span>
        <div>
          <h3 className="text-sm font-bold text-[#0F1B2D]">{title}</h3>
          <p className="text-xs text-[#5B6577]">{hint}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

function MoneyInput({
  label,
  value,
  onChange,
  unit = "£",
  hint,
  step,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  unit?: "£" | "%" | "min"
  hint?: string
  step?: number
}) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-[#0F1B2D]">{label}</span>
      <div className="relative mt-1">
        {unit === "£" && <span className="pointer-events-none absolute left-3 top-2 text-sm text-[#5B6577]">£</span>}
        <Input
          type="number"
          min={0}
          max={unit === "%" ? 100 : undefined}
          step={step ?? (unit === "£" ? 0.5 : 1)}
          value={value}
          onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
          className={`h-9 bg-white ${unit === "£" ? "pl-7" : "pr-10"}`}
        />
        {unit !== "£" && <span className="pointer-events-none absolute right-3 top-2 text-sm text-[#5B6577]">{unit}</span>}
      </div>
      {hint && <span className="mt-1 block text-[11px] text-[#5B6577]">{hint}</span>}
    </label>
  )
}

export function ExtrasPricingEditor() {
  const [pricing, setPricing] = useState<BookingExtrasPricing>(DEFAULT_EXTRAS_PRICING)
  const [holidayText, setHolidayText] = useState("")
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    getExtrasPricing().then((p) => {
      setPricing(p)
      setHolidayText(p.bankHolidays.join("\n"))
    })
  }, [])

  function change(patch: Partial<BookingExtrasPricing>) {
    setPricing((p) => ({ ...p, ...patch }))
    setDirty(true)
    setStatus(null)
  }
  const setNum = (key: NumberKey) => (n: number) => change({ [key]: n } as Partial<BookingExtrasPricing>)
  const setAirport = (kind: "airportDropOff" | "airportPickup", code: string, n: number) =>
    change({ [kind]: { ...pricing[kind], [code]: n } } as Partial<BookingExtrasPricing>)

  const holidayDates = holidayText
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  const badDates = holidayDates.filter((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)))

  async function save() {
    if (badDates.length) {
      setStatus({ ok: false, text: `Fix these bank holiday dates first (use YYYY-MM-DD): ${badDates.join(", ")}` })
      return
    }
    setSaving(true)
    setStatus(null)
    try {
      await saveExtrasPricing({ ...pricing, bankHolidays: holidayDates })
      setDirty(false)
      setStatus({ ok: true, text: "Saved. Customers now see these charges in their price." })
    } catch (err) {
      console.error(err)
      setStatus({ ok: false, text: "Could not save. Check your connection and admin access, then try again." })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E6EC] bg-white px-5 py-4">
        <div>
          <h2 className="text-base font-bold text-[#0F1B2D]">Extras &amp; charges</h2>
          <p className="text-xs text-[#5B6577]">
            Added to the customer&apos;s price as separate lines on the booking page. Leave a charge at 0 to switch it off.
          </p>
        </div>
        <Button onClick={save} disabled={!dirty || saving} className="bg-[#1F4FD8] text-white hover:bg-[#1F4FD8]/90">
          <Save className="mr-1.5 h-4 w-4" />
          {saving ? "Saving..." : dirty ? "Save extras & charges" : "Saved"}
        </Button>
      </div>
      {status && (
        <p role="status" className={`rounded-lg px-3 py-2 text-sm ${status.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
          {status.text}
        </p>
      )}

      <Section icon={UserCheck} title="Extras the customer can choose" hint="Shown as tick boxes on the booking page. Charged per journey (twice for a return).">
        <div className="grid gap-4 sm:grid-cols-3">
          <MoneyInput label="Meet & greet" value={pricing.meetAndGreet} onChange={setNum("meetAndGreet")} hint="Driver waits in arrivals with a name board." />
          <MoneyInput label="Child seat" value={pricing.childSeat} onChange={setNum("childSeat")} />
          <MoneyInput label="Return trip discount" unit="%" value={pricing.returnDiscountPercent} onChange={setNum("returnDiscountPercent")} hint="Taken off the fare when a return is booked." />
        </div>
      </Section>

      <Section icon={Plane} title="Airport charges" hint="Added automatically when a journey starts or ends at that airport. Check each airport's website for its current fee.">
        <div className="overflow-hidden rounded-lg border border-[#E2E6EC]">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F4F6F9] text-left text-xs font-semibold uppercase tracking-wide text-[#5B6577]">
                <th className="px-4 py-2.5">Airport</th>
                <th className="px-4 py-2.5">Drop-off charge</th>
                <th className="px-4 py-2.5">Pickup charge</th>
              </tr>
            </thead>
            <tbody>
              {CHARGE_AIRPORTS.map((a) => (
                <tr key={a.code} className="border-t border-[#EEF1F5]">
                  <td className="px-4 py-2 font-medium text-[#0F1B2D]">
                    {a.name} <span className="text-xs font-normal text-[#5B6577]">({a.code})</span>
                  </td>
                  {(["airportDropOff", "airportPickup"] as const).map((kind) => (
                    <td key={kind} className="px-4 py-2">
                      <div className="relative w-28">
                        <span className="pointer-events-none absolute left-3 top-1.5 text-sm text-[#5B6577]">£</span>
                        <Input
                          type="number"
                          min={0}
                          step={0.5}
                          aria-label={`${a.name} ${kind === "airportDropOff" ? "drop-off" : "pickup"} charge`}
                          value={pricing[kind][a.code] ?? 0}
                          onChange={(e) => setAirport(kind, a.code, Math.max(0, Number(e.target.value) || 0))}
                          className="h-8 pl-7"
                        />
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section icon={ParkingCircle} title="Airport parking" hint="Added to an airport pickup when the customer picks meet & greet (driver parks to meet them).">
          <MoneyInput label="Parking per airport pickup" value={pricing.airportParking} onChange={setNum("airportParking")} />
        </Section>

        <Section icon={Clock} title="Waiting time" hint="Told to the customer when booking an airport pickup. Extra waiting is charged after the journey, not up front.">
          <div className="grid grid-cols-2 gap-4">
            <MoneyInput label="Free waiting" unit="min" value={pricing.freeWaitingMinutes} onChange={setNum("freeWaitingMinutes")} hint="After the flight lands." />
            <MoneyInput label="Then per minute" value={pricing.waitingPerMinute} onChange={setNum("waitingPerMinute")} step={0.05} />
          </div>
        </Section>

        <Section icon={Landmark} title="London Congestion Charge" hint="Added once per journey that starts or ends in the central zone (EC, WC, W1, SW1, SE1, N1, E1, NW1).">
          <MoneyInput label="Charge per journey" value={pricing.congestionCharge} onChange={setNum("congestionCharge")} />
        </Section>

        <Section icon={Moon} title="Night surcharge" hint="A percentage added to the fare when the pickup time falls in these hours.">
          <div className="grid grid-cols-3 gap-4">
            <MoneyInput label="Surcharge" unit="%" value={pricing.nightSurchargePercent} onChange={setNum("nightSurchargePercent")} />
            {(["nightStartHour", "nightEndHour"] as const).map((key) => (
              <label key={key} className="block">
                <span className="text-xs font-semibold text-[#0F1B2D]">{key === "nightStartHour" ? "From" : "Until"}</span>
                <select
                  value={pricing[key]}
                  onChange={(e) => change({ [key]: Number(e.target.value) })}
                  className="mt-1 h-9 w-full rounded-md border border-[#E2E6EC] bg-white px-2 text-sm"
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>{hourLabel(h)}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </Section>
      </div>

      <Section icon={CalendarDays} title="Bank holiday surcharge" hint="A percentage added to the fare when the pickup date is one of these dates.">
        <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
          <MoneyInput label="Surcharge" unit="%" value={pricing.bankHolidaySurchargePercent} onChange={setNum("bankHolidaySurchargePercent")} />
          <label className="block">
            <span className="text-xs font-semibold text-[#0F1B2D]">Bank holiday dates</span>
            <textarea
              value={holidayText}
              onChange={(e) => {
                setHolidayText(e.target.value)
                setDirty(true)
                setStatus(null)
              }}
              rows={4}
              placeholder={"One date per line, e.g.\n2027-01-01\n2027-03-26"}
              className="mt-1 w-full rounded-md border border-[#E2E6EC] bg-white px-3 py-2 font-mono text-sm outline-none focus:border-[#1F4FD8]"
            />
            <span className="mt-1 block text-[11px] text-[#5B6577]">
              Format YYYY-MM-DD. Copy the dates from gov.uk/bank-holidays.
              {badDates.length > 0 && <span className="text-red-700"> Not valid: {badDates.join(", ")}</span>}
            </span>
          </label>
        </div>
      </Section>

      <p className="text-xs text-[#5B6577]">
        Night and bank holiday surcharges use the outward pickup date and time.
      </p>
    </div>
  )
}
