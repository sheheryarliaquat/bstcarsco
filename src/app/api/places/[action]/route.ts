// Address search through Google Places (server side, so the API key stays private).
//
//   GET /api/places/autocomplete?q=28+Canterbury+Avenue&session=<token>
//       -> { suggestions: [{ placeId, mainText, secondaryText, types }] }
//   GET /api/places/details?id=<placeId>&session=<token>
//       -> { location: { formattedAddress, latitude, longitude, placeId, postcode, city, country } }
//   GET /api/places/route?from=<lat>,<lng>&to=<lat>,<lng>
//       -> { miles, minutes }  real driving distance and time (Google Routes API)
//
// Needs GOOGLE_MAPS_API_KEY in GoDaddy -> app -> Settings -> Secrets, with
// "Places API (New)" and "Routes API" enabled on the key. Without it these
// answer 503 "places-unavailable": the address box falls back to OpenStreetMap
// and quotes fall back to an estimated road distance.

import { json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ action: string }> };

const API = "https://places.googleapis.com/v1";

function apiKey(): string {
  return (process.env.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_PLACES_API_KEY || "").trim();
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/** Session tokens group one search + its pick into a single billed session. */
function sessionToken(url: URL): string | undefined {
  const s = url.searchParams.get("session") || "";
  return /^[A-Za-z0-9_-]{8,64}$/.test(s) ? s : undefined;
}

type Prediction = {
  placePrediction?: {
    placeId?: string;
    types?: string[];
    structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } };
    text?: { text?: string };
  };
};

/** "51.53,-0.61" -> [51.53, -0.61], only for valid coordinates. */
function parsePoint(v: string | null): [number, number] | null {
  const m = (v || "").match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return [lat, lng];
}

type AddressComponent = { longText?: string; shortText?: string; types?: string[] };

export async function GET(request: Request, { params }: Params) {
  const { action } = await params;
  const key = apiKey();
  if (!key) return json({ error: { code: "places-unavailable", message: "GOOGLE_MAPS_API_KEY is not set." } }, 503);
  const url = new URL(request.url);
  const session = sessionToken(url);

  try {
    if (action === "autocomplete") {
      const q = (url.searchParams.get("q") || "").trim().slice(0, 200);
      if (q.length < 2) return json({ suggestions: [] });
      const res = await fetch(`${API}/places:autocomplete`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
        body: JSON.stringify({ input: q, includedRegionCodes: ["gb"], languageCode: "en-GB", sessionToken: session }),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await res.json().catch(() => ({}))) as { suggestions?: Prediction[]; error?: { message?: string } };
      if (!res.ok) {
        console.error("[places] autocomplete failed:", res.status, data.error?.message);
        return json({ error: { code: "places-error", message: "Address search failed." } }, 502);
      }
      const suggestions = (data.suggestions ?? [])
        .map((s) => s.placePrediction)
        .filter((p): p is NonNullable<Prediction["placePrediction"]> => Boolean(p?.placeId))
        .map((p) => ({
          placeId: str(p.placeId),
          mainText: str(p.structuredFormat?.mainText?.text) || str(p.text?.text),
          secondaryText: str(p.structuredFormat?.secondaryText?.text),
          types: p.types ?? [],
        }));
      return json({ suggestions });
    }

    if (action === "details") {
      const id = url.searchParams.get("id") || "";
      if (!/^[A-Za-z0-9_-]{10,300}$/.test(id)) return json({ error: { code: "invalid-argument", message: "Bad place id." } }, 400);
      const qs = new URLSearchParams({ languageCode: "en-GB", regionCode: "gb" });
      if (session) qs.set("sessionToken", session);
      const res = await fetch(`${API}/places/${id}?${qs}`, {
        headers: {
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": "id,displayName,formattedAddress,location,addressComponents,types",
        },
        signal: AbortSignal.timeout(8000),
      });
      const p = (await res.json().catch(() => ({}))) as {
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: { latitude?: number; longitude?: number };
        addressComponents?: AddressComponent[];
        types?: string[];
        error?: { message?: string };
      };
      if (!res.ok || typeof p.location?.latitude !== "number") {
        console.error("[places] details failed:", res.status, p.error?.message);
        return json({ error: { code: "places-error", message: "Could not load that address." } }, 502);
      }
      const comp = (type: string) => p.addressComponents?.find((c) => c.types?.includes(type));
      const address = (p.formattedAddress || "").replace(/,\s*(UK|United Kingdom)$/i, "");
      const name = str(p.displayName?.text);
      // Named places (airports, terminals, hotels) keep their name in front of the address.
      const formattedAddress = name && !address.toLowerCase().startsWith(name.toLowerCase()) && !/^\d/.test(address)
        ? `${name}, ${address}`
        : address || name;
      return json({
        location: {
          formattedAddress,
          latitude: p.location.latitude,
          longitude: p.location.longitude ?? 0,
          placeId: str(p.id) || id,
          postcode: str(comp("postal_code")?.longText),
          city: str(comp("postal_town")?.longText) || str(comp("locality")?.longText),
          country: str(comp("country")?.longText) || "United Kingdom",
        },
        types: p.types ?? [],
      });
    }

    if (action === "route") {
      const from = parsePoint(url.searchParams.get("from"));
      const to = parsePoint(url.searchParams.get("to"));
      if (!from || !to) return json({ error: { code: "invalid-argument", message: "Bad from/to." } }, 400);
      const point = (p: [number, number]) => ({ location: { latLng: { latitude: p[0], longitude: p[1] } } });
      const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
        },
        body: JSON.stringify({
          origin: point(from),
          destination: point(to),
          travelMode: "DRIVE",
          routingPreference: "TRAFFIC_UNAWARE",
          units: "IMPERIAL",
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        routes?: { distanceMeters?: number; duration?: string }[];
        error?: { message?: string };
      };
      const route = data.routes?.[0];
      if (!res.ok || typeof route?.distanceMeters !== "number") {
        console.error("[places] route failed:", res.status, data.error?.message);
        return json({ error: { code: "places-error", message: "Could not work out the driving distance." } }, 502);
      }
      const seconds = parseFloat(String(route.duration ?? "0").replace(/s$/, "")) || 0;
      return json({
        miles: Math.round((route.distanceMeters / 1609.344) * 10) / 10,
        minutes: Math.max(Math.round(seconds / 60), 1),
      });
    }

    return json({ error: { code: "not-found", message: "Unknown action." } }, 404);
  } catch (err) {
    console.error("[places] request failed:", err);
    return json({ error: { code: "places-error", message: "Address search failed." } }, 502);
  }
}
