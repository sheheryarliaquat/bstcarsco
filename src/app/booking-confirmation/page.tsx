"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  MapPin,
  Calendar,
  Car,
  Building2,
  Users,
  Briefcase,
  CreditCard,
  Mail,
  Headphones,
  ArrowRight,
  Download,
  ExternalLink,
  User,
  Banknote,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { BookingProgress } from "@/components/booking/BookingProgress";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { getBookingByIdAnySource } from "@/lib/services/booking-service";
import { startTylPayment } from "@/lib/services/tyl-payment";
import { ensureAuthSession } from "@/lib/firebase/auth";
import { getVehicle } from "@/lib/services/vehicle-service";
import { getDocument, onDocumentSnapshot } from "@/lib/firebase/firestore";
import { BookingStatus, type Booking, type Operator } from "@/types";
import { format } from "date-fns";

function ConfirmationContent() {
  const searchParams = useSearchParams();
  const paymentMethod = searchParams.get("payment") || "card";
  const bookingId = searchParams.get("bookingId");

  const [booking, setBooking] = useState<Booking | null>(null);
  const [vehicleDescription, setVehicleDescription] = useState<string | null>(null);
  const [operatorName, setOperatorName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState("");

  useEffect(() => {
    if (!bookingId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    // Same rationale as checkout: reading the booking back requires an
    // authenticated (possibly anonymous) session matching its passengerId.
    ensureAuthSession()
      .then(() => getBookingByIdAnySource(bookingId))
      .then(async (found) => {
        if (cancelled || !found) return;
        setBooking(found);
        const [vehicle, operator] = await Promise.all([
          found.vehicleId ? getVehicle(found.vehicleId).catch(() => null) : null,
          found.operatorId ? getDocument<Operator>("users", found.operatorId).catch(() => null) : null,
        ]);
        if (cancelled) return;
        if (vehicle) setVehicleDescription(`${vehicle.make} ${vehicle.model}`);
        if (operator) setOperatorName(operator.companyName);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    // Keep the status current (e.g. when the admin approves a cash booking)
    // while this page is open. Bookings kept only on this device have no
    // server copy; for those the poll just finds nothing.
    const stop = onDocumentSnapshot<Booking>(
      "bookings",
      bookingId,
      (live) => {
        if (!cancelled && live) setBooking((prev) => (prev ? { ...prev, ...live } : live));
      },
      () => undefined
    );
    return () => {
      cancelled = true;
      stop();
    };
  }, [bookingId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-[#1F4FD8] border-t-transparent" />
          <p className="text-sm text-[#5B6577]">Loading booking details...</p>
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9]">
        <div className="text-center">
          <h1 className="text-xl font-bold text-[#0F1B2D]">Booking not found</h1>
          <p className="mt-2 text-sm text-[#5B6577]">
            We couldn&apos;t find that booking. If you just paid, check your email for confirmation.
          </p>
          <Button
            render={<Link href="/" />}
            nativeButton={false}
            className="mt-4 bg-[#1F4FD8] text-white hover:bg-[#1F4FD8]/90"
          >
            Back to Home
          </Button>
        </div>
      </div>
    );
  }

  // Status comes from the booking itself, not the link, so it changes once the admin acts.
  // Cash or card comes from the saved booking; the link's ?payment= is only a fallback.
  const isCash = (booking.paymentMethod ?? paymentMethod) === "cash";
  const status = booking.bookingStatus as BookingStatus | undefined;
  const awaitingApproval = status === BookingStatus.CashPendingApproval || (isCash && !status);
  const paymentFailed = status === BookingStatus.PaymentFailed || (paymentMethod === "failed" && status === BookingStatus.PendingPayment);
  const awaitingPayment = status === BookingStatus.PendingPayment && !paymentFailed;
  const isCancelled =
    typeof status === "string" && (status.startsWith("cancelled") || status === BookingStatus.NoShow);

  return (
    <div className="min-h-screen bg-[#F4F6F9]">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
        <BookingProgress currentStep="confirmed" />

        <div className="mt-8 text-center">
          <div className="relative mx-auto mb-6 flex h-20 w-20 items-center justify-center">
            <div className="absolute inset-0 animate-ping rounded-full bg-[#168A55]/20" />
            <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-[#168A55]/10">
              <CheckCircle2 className="h-10 w-10 text-[#168A55]" />
            </div>
          </div>
          <h1 className="text-3xl font-bold text-[#0F1B2D]">
            {paymentFailed
              ? "Payment Not Completed"
              : awaitingPayment
                ? "Waiting for Payment"
                : awaitingApproval
                  ? "Booking Submitted!"
                  : isCancelled
                    ? "Booking Cancelled"
                    : "Booking Confirmed!"}
          </h1>
          <p className="mt-2 text-[#5B6577]">
            Your booking reference is{" "}
            <span className="font-mono font-bold text-[#0F1B2D]">
              {booking.bookingNumber}
            </span>
          </p>
          {(paymentFailed || awaitingPayment) && (
            <div className="mx-auto mt-4 max-w-md rounded-lg border border-amber-200 bg-amber-50 p-4 text-left">
              <p className="text-sm font-semibold text-amber-800">
                {paymentFailed ? "Your card payment didn't go through" : "We haven't received your payment yet"}
              </p>
              <p className="mt-1 text-sm text-amber-700">
                {paymentFailed
                  ? "No money has been taken. You can try again with the same or another card."
                  : "If you've just paid, refresh this page in a moment. Otherwise you can pay now."}
              </p>
              {retryError && <p className="mt-2 text-sm text-red-700">{retryError}</p>}
              <Button
                onClick={async () => {
                  setRetrying(true)
                  setRetryError("")
                  try {
                    await startTylPayment(searchParams.get("bookingId") ?? "")
                  } catch (err) {
                    setRetryError(err instanceof Error ? err.message : "Could not open the payment page.")
                    setRetrying(false)
                  }
                }}
                disabled={retrying}
                className="mt-3 bg-[#1F4FD8] text-white hover:bg-[#1F4FD8]/90"
              >
                {retrying ? "Opening payment page..." : `Pay £${Number(booking.total ?? 0).toFixed(2)} by card`}
              </Button>
            </div>
          )}
          {isCancelled && (
            <div className="mx-auto mt-4 max-w-md rounded-lg border border-red-200 bg-red-50 p-4">
              <div className="flex items-start gap-3">
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div className="text-left">
                  <p className="text-sm font-semibold text-red-800">This booking was cancelled</p>
                  <p className="mt-1 text-sm text-red-700">
                    Please contact support if you have any questions.
                  </p>
                </div>
              </div>
            </div>
          )}
          {isCash && !awaitingApproval && !isCancelled && (
            <div className="mx-auto mt-4 max-w-md rounded-lg border border-green-200 bg-green-50 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#168A55]" />
                <div className="text-left">
                  <p className="text-sm font-semibold text-[#14532D]">Approved</p>
                  <p className="mt-1 text-sm text-[#166534]">
                    Your booking is confirmed. Please pay the driver in cash on the day.
                  </p>
                </div>
              </div>
            </div>
          )}
          {awaitingApproval && (
            <div className="mx-auto mt-4 max-w-md rounded-lg border border-amber-200 bg-amber-50 p-4">
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="text-left">
                  <p className="text-sm font-semibold text-amber-800">
                    Awaiting Approval
                  </p>
                  <p className="mt-1 text-sm text-amber-700">
                    Your cash booking has been submitted and is awaiting admin
                    approval. You will receive a notification once your booking
                    is confirmed and a driver is assigned.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-8 rounded-xl border border-[#E2E6EC] bg-white p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#0F1B2D]">
              Booking Details
            </h2>
            <Badge
              className={
                awaitingApproval
                  ? "bg-amber-100 text-amber-700"
                  : isCancelled
                    ? "bg-red-100 text-red-700"
                    : "bg-[#168A55]/10 text-[#168A55]"
              }
            >
              {awaitingApproval ? "Pending Approval" : isCancelled ? "Cancelled" : "Confirmed"}
            </Badge>
          </div>

          <div className="mb-4 space-y-3">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1F4FD8]" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-[#5B6577]">Pickup</p>
                <p className="text-sm font-medium text-[#0F1B2D]">
                  {booking.pickup.formattedAddress}
                </p>
              </div>
            </div>
            <div className="ml-1.5 h-3 border-l-2 border-dashed border-[#E2E6EC]" />
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#168A55]" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-[#5B6577]">Destination</p>
                <p className="text-sm font-medium text-[#0F1B2D]">
                  {booking.destination.formattedAddress}
                </p>
              </div>
            </div>
          </div>

          <Separator className="my-4" />

          <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-[#5B6577]">Date & Time</p>
              <div className="mt-1 flex items-center gap-1.5 text-[#0F1B2D]">
                <Calendar className="h-3.5 w-3.5 text-[#5B6577]" />
                <span className="font-medium">
                  {format(new Date(booking.date), "dd MMM yyyy")}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[#0F1B2D]">
                <Clock className="h-3.5 w-3.5 text-[#5B6577]" />
                <span className="font-medium">{booking.pickupTime}</span>
              </div>
            </div>
            <div>
              <p className="text-xs text-[#5B6577]">Vehicle</p>
              <div className="mt-1 flex items-center gap-1.5 text-[#0F1B2D]">
                <Car className="h-3.5 w-3.5 text-[#5B6577]" />
                <span className="font-medium">
                  {vehicleDescription ?? booking.vehicleType}
                </span>
              </div>
            </div>
            <div>
              <p className="text-xs text-[#5B6577]">Operator</p>
              <div className="mt-1 flex items-center gap-1.5 text-[#0F1B2D]">
                <Building2 className="h-3.5 w-3.5 text-[#5B6577]" />
                <span className="font-medium">{operatorName ?? "Unknown Operator"}</span>
              </div>
            </div>
            <div>
              <p className="text-xs text-[#5B6577]">Driver</p>
              <div className="mt-1 flex items-center gap-1.5 text-[#0F1B2D]">
                <User className="h-3.5 w-3.5 text-[#5B6577]" />
                <span className="font-medium text-[#5B6577]">
                  To be assigned
                </span>
              </div>
            </div>
            <div>
              <p className="text-xs text-[#5B6577]">Passengers</p>
              <div className="mt-1 flex items-center gap-1.5 text-[#0F1B2D]">
                <Users className="h-3.5 w-3.5 text-[#5B6577]" />
                <span className="font-medium">
                  {booking.passengers}{" "}
                  {booking.passengers === 1 ? "Passenger" : "Passengers"}
                </span>
              </div>
            </div>
            <div>
              <p className="text-xs text-[#5B6577]">Luggage</p>
              <div className="mt-1 flex items-center gap-1.5 text-[#0F1B2D]">
                <Briefcase className="h-3.5 w-3.5 text-[#5B6577]" />
                <span className="font-medium">
                  {booking.luggage}{" "}
                  {booking.luggage === 1 ? "Item" : "Items"}
                </span>
              </div>
            </div>
          </div>

          <Separator className="my-4" />

          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-[#5B6577]">
                {isCash ? "Amount to Pay" : "Total Paid"}
              </p>
              <p className="text-2xl font-bold text-[#0F1B2D]">
                £{booking.total.toFixed(2)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#5B6577]">Payment Status</p>
              <div className="mt-1 flex items-center gap-1.5">
                {isCash ? (
                  <>
                    <Banknote className="h-4 w-4 text-amber-600" />
                    <Badge className="bg-amber-100 text-amber-700">
                      Pay Cash
                    </Badge>
                  </>
                ) : (
                  <>
                    <CreditCard className="h-4 w-4 text-[#168A55]" />
                    <Badge className="bg-[#168A55]/10 text-[#168A55]">
                      Paid
                    </Badge>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Button
            variant="outline"
            className="h-auto flex-col gap-1 py-4"
            render={<Link href="/passenger/history" />}
            nativeButton={false}
          >
            <ExternalLink className="h-5 w-5 text-[#0F1B2D]" />
            <span className="text-xs">View Booking</span>
          </Button>
          <Button
            variant="outline"
            className="h-auto flex-col gap-1 py-4"
            render={<Link href="#" />}
            nativeButton={false}
          >
            <Download className="h-5 w-5 text-[#0F1B2D]" />
            <span className="text-xs">Download Receipt</span>
          </Button>
          <Button
            variant="outline"
            className="h-auto flex-col gap-1 py-4"
            render={<Link href="#" />}
            nativeButton={false}
          >
            <Mail className="h-5 w-5 text-[#0F1B2D]" />
            <span className="text-xs">Email Confirmation</span>
          </Button>
          <Button
            variant="outline"
            className="h-auto flex-col gap-1 py-4"
            render={<Link href="/help" />}
            nativeButton={false}
          >
            <Headphones className="h-5 w-5 text-[#0F1B2D]" />
            <span className="text-xs">Contact Support</span>
          </Button>
        </div>

        <div className="mt-8 text-center">
          <Button
            render={<Link href="/" />}
            nativeButton={false}
            size="lg"
            className="bg-[#1F4FD8] px-8 text-white hover:bg-[#1F4FD8]/90"
          >
            Book Another Journey
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function BookingConfirmationPage() {
  return (
    <PublicLayout>
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9]">
          <div className="text-center">
            <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-[#1F4FD8] border-t-transparent" />
            <p className="text-sm text-[#5B6577]">Loading booking details...</p>
          </div>
        </div>
      }
    >
      <ConfirmationContent />
    </Suspense>
    </PublicLayout>
  );
}
