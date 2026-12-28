// Card payments through Tyl by NatWest (Fiserv IPG "Connect" hosted payment page).
//
//   GET  /api/payments/tyl/status            -> { enabled, test }
//   POST /api/payments/tyl/start  { bookingId } -> { url, fields }   (browser posts the form to Tyl)
//   POST /api/payments/tyl/return            <- Tyl sends the customer back here (form post), we redirect
//   POST /api/payments/tyl/notify            <- Tyl server-to-server notification
//
// Settings (GoDaddy -> app -> Settings -> Secrets):
//   TYL_STORE_ID       store name from Tyl, e.g. 7220542649
//   TYL_SHARED_SECRET  the "password / shared secret" Tyl emails separately
//   TYL_MODE           "test" (test.ipg-online.com) or "live" (www.ipg-online.com). Default test.
// Without TYL_STORE_ID and TYL_SHARED_SECRET card payments stay as before.
//
// Bookings are only marked paid after Tyl's signed answer (response_hash or
// notification_hash) checks out with the shared secret and the amount matches.

import { createHmac, timingSafeEqual } from "node:crypto";
import { withConnection, isMysqlConfigured, type Db } from "@/lib/mysql/db";
import { getDoc, putDoc, type DocData } from "@/lib/server/docstore";
import { handle, json, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ action: string }> };

const GBP = "826";

function config() {
  const storename = (process.env.TYL_STORE_ID || "").trim();
  const secret = process.env.TYL_SHARED_SECRET || "";
  const live = (process.env.TYL_MODE || "test").trim().toLowerCase() === "live";
  return {
    storename,
    secret,
    live,
    enabled: Boolean(storename && secret),
    gateway: live
      ? "https://www.ipg-online.com/connect/gateway/processing"
      : "https://test.ipg-online.com/connect/gateway/processing",
  };
}

function hmac(secret: string, text: string): string {
  return createHmac("sha256", secret).update(text, "utf8").digest("base64");
}

function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** "2026:12:28-21:30:05" in London time, as the gateway expects with timezone Europe/London. */
function londonDateTime(d = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value])
  );
  const hour = parts.hour === "24" ? "00" : parts.hour;
  return `${parts.year}:${parts.month}:${parts.day}-${hour}:${parts.minute}:${parts.second}`;
}

function siteOrigin(request: Request): string {
  const fixed = (process.env.SITE_URL || "").trim().replace(/\/+$/, "");
  if (fixed) return fixed;
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0].trim();
  const proto = (request.headers.get("x-forwarded-proto") ?? "https").split(",")[0].trim();
  return host ? `${proto}://${host}` : new URL(request.url).origin;
}

function money(n: unknown): string {
  const v = typeof n === "number" ? n : Number(n);
  return Number.isFinite(v) ? v.toFixed(2) : "";
}

/** Booking id from our order id "<bookingId>-<attempt>". */
function bookingIdFromOid(oid: string): string {
  const i = oid.lastIndexOf("-");
  return i > 0 ? oid.slice(0, i) : oid;
}

async function readForm(request: Request): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  try {
    const form = await request.formData();
    form.forEach((v, k) => {
      if (typeof v === "string") out[k] = v;
    });
  } catch {
    // empty or not a form
  }
  return out;
}

type Outcome = "paid" | "failed" | "invalid";

/**
 * Check Tyl's answer and update the booking. `hashFields` are the values in the order
 * the gateway signs them; `hash` is the value it sent.
 */
async function settle(db: Db, data: Record<string, string>, kind: "response" | "notification"): Promise<{ outcome: Outcome; bookingId: string }> {
  const cfg = config();
  const oid = data.oid || "";
  const bookingId = bookingIdFromOid(oid);
  if (!cfg.enabled || !bookingId) return { outcome: "invalid", bookingId };

  const booking = await getDoc(db, "bookings", bookingId);
  const tyl = (booking?.tyl ?? {}) as DocData;
  if (!booking || tyl.oid !== oid || typeof tyl.txndatetime !== "string") return { outcome: "invalid", bookingId };

  const approval = data.approval_code || "";
  const chargetotal = data.chargetotal || "";
  const currency = data.currency || "";
  const txndatetime = tyl.txndatetime as string;
  const signed =
    kind === "response"
      ? [approval, chargetotal, currency, txndatetime, cfg.storename].join("|")
      : [chargetotal, currency, txndatetime, cfg.storename, approval].join("|");
  const sent = kind === "response" ? data.response_hash || data.extended_response_hash || "" : data.notification_hash || "";
  if (!sent || !sameHash(hmac(cfg.secret, signed), sent)) {
    console.warn(`[tyl] ${kind} hash did not match for booking ${bookingId}`);
    return { outcome: "invalid", bookingId };
  }

  const approved =
    approval.toUpperCase().startsWith("Y") &&
    (!data.status || data.status.toUpperCase() === "APPROVED") &&
    chargetotal === money(tyl.chargetotal) &&
    currency === GBP;

  if (booking.paymentStatus === "completed") return { outcome: "paid", bookingId }; // already settled

  const now = new Date().toISOString();
  const update: DocData = {
    ...booking,
    tyl: {
      ...tyl,
      approvalCode: approval,
      status: data.status || "",
      ipgTransactionId: data.ipgTransactionId || tyl.ipgTransactionId || "",
      failReason: approved ? "" : data.fail_reason || "",
      settledAt: now,
    },
    updatedAt: now,
  };
  if (approved) {
    update.paymentStatus = "completed";
    update.bookingStatus = "confirmed";
    update.paidAt = now;
  } else if (booking.bookingStatus === "pending_payment") {
    update.paymentStatus = "failed";
    update.bookingStatus = "payment_failed";
  }
  delete (update as { id?: unknown }).id;
  await putDoc(db, "bookings", bookingId, update);
  return { outcome: approved ? "paid" : "failed", bookingId };
}

export async function GET(_request: Request, { params }: Params) {
  const { action } = await params;
  if (action !== "status") return json({ error: { code: "not-found", message: "Unknown action." } }, 404);
  const cfg = config();
  return json({ enabled: cfg.enabled, test: !cfg.live });
}

export async function POST(request: Request, { params }: Params) {
  const { action } = await params;

  if (action === "start") {
    return handle(request, async (db) => {
      const cfg = config();
      if (!cfg.enabled) return json({ error: { code: "unavailable", message: "Card payments are not set up." } }, 503);
      const body = (await readJson(request)) as { bookingId?: unknown };
      const bookingId = typeof body.bookingId === "string" ? body.bookingId : "";
      const booking = bookingId ? await getDoc(db, "bookings", bookingId) : null;
      if (!booking) return json({ error: { code: "not-found", message: "Booking not found." } }, 404);
      if (booking.paymentMethod !== "card" || booking.paymentStatus === "completed") {
        return json({ error: { code: "failed-precondition", message: "This booking does not need a card payment." } }, 409);
      }
      const chargetotal = money(booking.total);
      if (!chargetotal || Number(chargetotal) <= 0) {
        return json({ error: { code: "failed-precondition", message: "This booking has no amount to pay." } }, 409);
      }

      const origin = siteOrigin(request);
      const attempt = (((booking.tyl as DocData | undefined)?.attempt as number) || 0) + 1;
      const oid = `${bookingId}-${attempt}`;
      const txndatetime = londonDateTime();
      const fields: Record<string, string> = {
        txntype: "sale",
        timezone: "Europe/London",
        txndatetime,
        hash_algorithm: "HMACSHA256",
        storename: cfg.storename,
        chargetotal,
        currency: GBP,
        checkoutoption: "combinedpage",
        oid,
        language: "en_GB",
        responseSuccessURL: `${origin}/api/payments/tyl/return`,
        responseFailURL: `${origin}/api/payments/tyl/return`,
        transactionNotificationURL: `${origin}/api/payments/tyl/notify`,
      };
      const email = (booking.passengerDetails as DocData | undefined)?.email;
      if (typeof email === "string" && email.includes("@")) fields.email = email.slice(0, 64);
      // hashExtended: values of every field, sorted by field name, joined with "|".
      const toSign = Object.keys(fields)
        .sort()
        .map((k) => fields[k])
        .join("|");
      fields.hashExtended = hmac(cfg.secret, toSign);

      const now = new Date().toISOString();
      const update: DocData = {
        ...booking,
        tyl: { oid, txndatetime, chargetotal, attempt, startedAt: now, live: cfg.live },
        paymentStatus: "pending",
        bookingStatus: "pending_payment",
        updatedAt: now,
      };
      delete (update as { id?: unknown }).id;
      await putDoc(db, "bookings", bookingId, update);
      return json({ url: cfg.gateway, fields });
    });
  }

  if (action === "return" || action === "notify") {
    if (!isMysqlConfigured()) return json({ error: { code: "backend-unavailable", message: "Database not configured." } }, 503);
    const data = await readForm(request);
    try {
      const { outcome, bookingId } = await withConnection((db) =>
        settle(db, data, action === "return" ? "response" : "notification")
      );
      if (action === "notify") {
        return new Response(null, { status: outcome === "invalid" ? 400 : 204 });
      }
      const origin = siteOrigin(request);
      const target =
        outcome === "paid"
          ? `/booking-confirmation?payment=card&bookingId=${encodeURIComponent(bookingId)}`
          : `/booking-confirmation?payment=failed&bookingId=${encodeURIComponent(bookingId)}`;
      return Response.redirect(`${origin}${target}`, 303);
    } catch (err) {
      console.error("[tyl] could not record payment result:", err);
      if (action === "notify") return new Response(null, { status: 500 }); // Tyl retries
      return Response.redirect(`${siteOrigin(request)}/booking-confirmation?payment=failed`, 303);
    }
  }

  return json({ error: { code: "not-found", message: "Unknown action." } }, 404);
}
