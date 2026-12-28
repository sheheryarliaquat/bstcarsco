'use client';

import { getDocument, batchSet } from '@/lib/firebase/firestore';
import { isFirebaseConfigured } from '@/lib/firebase/config';
import type { BookingExtrasPricing, Location } from '@/types';
import { locationMatchesArea } from './route-fare-service';

const SETTINGS_COLLECTION = 'settings';
const EXTRAS_DOC_ID = 'bookingExtras';
const LOCAL_EXTRAS_KEY = 'bst_booking_extras';

/** Extras are free until an admin sets a price. */
export const DEFAULT_EXTRAS_PRICING: BookingExtrasPricing = {
  meetAndGreet: 0,
  childSeat: 0,
  returnDiscountPercent: 0,
  airportDropOff: {},
  airportPickup: {},
  airportParking: 0,
  freeWaitingMinutes: 0,
  waitingPerMinute: 0,
  congestionCharge: 0,
  nightSurchargePercent: 0,
  nightStartHour: 23,
  nightEndHour: 5,
  bankHolidaySurchargePercent: 0,
  bankHolidays: [],
};

/** London airports that can have their own drop-off / pickup charges. */
export const CHARGE_AIRPORTS: { code: string; name: string }[] = [
  { code: 'LHR', name: 'Heathrow' },
  { code: 'LGW', name: 'Gatwick' },
  { code: 'STN', name: 'Stansted' },
  { code: 'LTN', name: 'Luton' },
  { code: 'LCY', name: 'London City' },
];

/** Postcode districts inside (or touching) the London Congestion Charge zone. */
const CONGESTION_DISTRICTS = ['EC1', 'EC2', 'EC3', 'EC4', 'WC1', 'WC2', 'W1', 'SW1', 'SE1', 'N1', 'E1', 'NW1'];

function normalise(p: Partial<BookingExtrasPricing> | null | undefined): BookingExtrasPricing {
  const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback);
  const d = DEFAULT_EXTRAS_PRICING;
  const fees = (v: unknown): Record<string, number> => {
    const out: Record<string, number> = {};
    if (v && typeof v === 'object') {
      for (const a of CHARGE_AIRPORTS) {
        const n = num((v as Record<string, unknown>)[a.code], 0);
        if (n > 0) out[a.code] = n;
      }
    }
    return out;
  };
  const hour = (v: unknown, fallback: number) => Math.min(Math.floor(num(v, fallback)), 23);
  return {
    meetAndGreet: num(p?.meetAndGreet, d.meetAndGreet),
    childSeat: num(p?.childSeat, d.childSeat),
    returnDiscountPercent: Math.min(num(p?.returnDiscountPercent, 0), 100),
    airportDropOff: fees(p?.airportDropOff),
    airportPickup: fees(p?.airportPickup),
    airportParking: num(p?.airportParking, 0),
    freeWaitingMinutes: Math.floor(num(p?.freeWaitingMinutes, 0)),
    waitingPerMinute: num(p?.waitingPerMinute, 0),
    congestionCharge: num(p?.congestionCharge, 0),
    nightSurchargePercent: Math.min(num(p?.nightSurchargePercent, 0), 100),
    nightStartHour: hour(p?.nightStartHour, d.nightStartHour),
    nightEndHour: hour(p?.nightEndHour, d.nightEndHour),
    bankHolidaySurchargePercent: Math.min(num(p?.bankHolidaySurchargePercent, 0), 100),
    bankHolidays: Array.isArray(p?.bankHolidays)
      ? [...new Set(p!.bankHolidays.filter((x): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)))].sort()
      : [],
  };
}

function readLocal(): BookingExtrasPricing {
  if (typeof window === 'undefined') return DEFAULT_EXTRAS_PRICING;
  try {
    return normalise(JSON.parse(localStorage.getItem(LOCAL_EXTRAS_KEY) || 'null'));
  } catch {
    return DEFAULT_EXTRAS_PRICING;
  }
}

function writeLocal(p: BookingExtrasPricing): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_EXTRAS_KEY, JSON.stringify(p));
  } catch {
    // Ignore — pricing still applies for this page view.
  }
}

export async function getExtrasPricing(): Promise<BookingExtrasPricing> {
  if (!isFirebaseConfigured()) return readLocal();
  try {
    const doc = await getDocument<Partial<BookingExtrasPricing>>(SETTINGS_COLLECTION, EXTRAS_DOC_ID);
    const pricing = normalise(doc);
    writeLocal(pricing);
    return pricing;
  } catch (err) {
    console.error('getExtrasPricing: using local copy —', err);
    return readLocal();
  }
}

export async function saveExtrasPricing(pricing: BookingExtrasPricing): Promise<void> {
  const clean = normalise(pricing);
  writeLocal(clean);
  if (!isFirebaseConfigured()) return;
  await batchSet([{ collectionName: SETTINGS_COLLECTION, id: EXTRAS_DOC_ID, data: { ...clean } }]);
}

export interface ExtrasChoice {
  isReturn: boolean;
  meetAndGreet: boolean;
  childSeat: boolean;
}

export interface JourneyPriceLine {
  label: string;
  amount: number;
}

export interface JourneyPrice {
  /** Price of one trip, before extras. */
  fare: number;
  lines: JourneyPriceLine[];
  /** Fare (both legs for a return) plus extras, before VAT. */
  subtotal: number;
  /** Things to tell the customer that aren't charged now (e.g. waiting time). */
  notes: string[];
}

/** Where and when the journey is, so airport, congestion and time charges can be added. */
export interface JourneyDetails {
  pickup: Location;
  destination: Location;
  /** Outward pickup date. */
  date?: Date;
  /** Outward pickup time, "HH:MM". */
  time?: string;
}

/** The London airport (code) an address is at, if any. */
export function airportCodeOf(loc: Location): string | null {
  return CHARGE_AIRPORTS.find((a) => locationMatchesArea(loc, a.code))?.code ?? null;
}

function inCongestionZone(loc: Location): boolean {
  return CONGESTION_DISTRICTS.some((d) => locationMatchesArea(loc, d));
}

function localDateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** True when `hour` falls in the night window, which may run past midnight (e.g. 23–5). */
function isNightHour(hour: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Work out the price of a journey including return leg, extras and charges. */
export function calculateJourneyPrice(
  fare: number,
  choice: ExtrasChoice,
  pricing: BookingExtrasPricing,
  journey?: JourneyDetails
): JourneyPrice {
  const notes: string[] = [];
  const lines: JourneyPriceLine[] = [];
  if (choice.isReturn) {
    lines.push({ label: 'Outward journey', amount: round2(fare) });
    lines.push({ label: 'Return journey', amount: round2(fare) });
    if (pricing.returnDiscountPercent > 0) {
      lines.push({
        label: `Return discount (${pricing.returnDiscountPercent}%)`,
        amount: -round2(fare * 2 * (pricing.returnDiscountPercent / 100)),
      });
    }
  } else {
    lines.push({ label: 'Journey fare', amount: round2(fare) });
  }
  // Extras are charged on each leg of the trip.
  const legs = choice.isReturn ? 2 : 1;
  if (choice.meetAndGreet) {
    lines.push({ label: legs > 1 ? 'Meet & greet (×2)' : 'Meet & greet', amount: round2(pricing.meetAndGreet * legs) });
  }
  if (choice.childSeat) {
    lines.push({ label: legs > 1 ? 'Child seat (×2)' : 'Child seat', amount: round2(pricing.childSeat * legs) });
  }

  if (journey) {
    const legsList = [{ from: journey.pickup, to: journey.destination, label: '' }];
    if (choice.isReturn) legsList.push({ from: journey.destination, to: journey.pickup, label: ' (return)' });
    const nameOf = (code: string) => CHARGE_AIRPORTS.find((a) => a.code === code)?.name ?? code;
    let airportPickupLeg = false;

    for (const leg of legsList) {
      const fromAirport = airportCodeOf(leg.from);
      const toAirport = airportCodeOf(leg.to);
      if (fromAirport) {
        airportPickupLeg = true;
        const fee = pricing.airportPickup[fromAirport] ?? 0;
        if (fee > 0) lines.push({ label: `${nameOf(fromAirport)} pickup charge${leg.label}`, amount: round2(fee) });
        if (choice.meetAndGreet && pricing.airportParking > 0) {
          lines.push({ label: `Airport parking (meet & greet)${leg.label}`, amount: round2(pricing.airportParking) });
        }
      }
      if (toAirport) {
        const fee = pricing.airportDropOff[toAirport] ?? 0;
        if (fee > 0) lines.push({ label: `${nameOf(toAirport)} drop-off charge${leg.label}`, amount: round2(fee) });
      }
      if (pricing.congestionCharge > 0 && (inCongestionZone(leg.from) || inCongestionZone(leg.to))) {
        lines.push({ label: `London Congestion Charge${leg.label}`, amount: round2(pricing.congestionCharge) });
      }
    }

    // Time-based surcharges use the outward pickup date and time.
    const hour = journey.time ? parseInt(journey.time.split(':')[0], 10) : NaN;
    if (pricing.nightSurchargePercent > 0 && Number.isFinite(hour) &&
        isNightHour(hour, pricing.nightStartHour, pricing.nightEndHour)) {
      lines.push({
        label: `Night surcharge (${pricing.nightSurchargePercent}%)`,
        amount: round2(fare * legs * (pricing.nightSurchargePercent / 100)),
      });
    }
    if (pricing.bankHolidaySurchargePercent > 0 && journey.date &&
        pricing.bankHolidays.includes(localDateKey(journey.date))) {
      lines.push({
        label: `Bank holiday surcharge (${pricing.bankHolidaySurchargePercent}%)`,
        amount: round2(fare * legs * (pricing.bankHolidaySurchargePercent / 100)),
      });
    }

    if (airportPickupLeg && pricing.freeWaitingMinutes > 0) {
      notes.push(
        pricing.waitingPerMinute > 0
          ? `Includes ${pricing.freeWaitingMinutes} minutes free waiting after your flight lands, then £${pricing.waitingPerMinute.toFixed(2)} per minute.`
          : `Includes ${pricing.freeWaitingMinutes} minutes free waiting after your flight lands.`
      );
    }
  }

  const subtotal = round2(lines.reduce((n, l) => n + l.amount, 0));
  return { fare: round2(fare), lines, subtotal, notes };
}
