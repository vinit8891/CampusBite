'use client';

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { ArrowLeft, Phone, MapPin, CheckCircle2 } from "lucide-react";

import { getOrderById, findOrderInStorage } from "@/services/orderService";
import { AuthHttpError } from "@/services/authFetch";
import { usePolling } from "@/hooks/usePolling";
import type { Order } from "@/types/orders";
import { ROUTES, restaurantDetailsPath } from "@/lib/routes";
import OrderTimeline from "@/components/orders/OrderTimeline";
import { getCalibratedAppPrice, calculateCodRounding } from "@/lib/pricingEngine";
import { formatINR } from "@/lib/formatters";

const ReviewModal = dynamic(
  () => import("@/components/reviews/ReviewModal"),
  { ssr: false }
);

function getStatusHeroDetails(status?: string): {
  title: string;
  subtitle: string;
  showOtp: boolean;
} {
  const s = (status || "").toUpperCase().replace(/[-\s]/g, "_").trim();

  if (s === "DELIVERED" || s === "COMPLETED") {
    return {
      title: "Order Delivered",
      subtitle: "Enjoy your meal!",
      showOtp: false,
    };
  }

  if (
    s === "OUT_FOR_DELIVERY" ||
    s === "ARRIVED_AT_GATE" ||
    s === "IN_TRANSIT" ||
    s === "ON_THE_WAY"
  ) {
    return {
      title: "Out for Delivery",
      subtitle: "Arriving at your drop location",
      showOtp: true,
    };
  }

  if (
    s === "READY_FOR_PICKUP" ||
    s === "RUNNER_ASSIGNED" ||
    s === "ASSIGNED" ||
    s === "PICKED_UP" ||
    s === "READY"
  ) {
    return {
      title: "Runner Heading to Canteen",
      subtitle: "Runner is on the way to collect your meal",
      showOtp: true,
    };
  }

  if (
    s === "KITCHEN_PREPARING" ||
    s === "PREPARING" ||
    s === "ACCEPTED" ||
    s === "COOKING" ||
    s === "IN_PREP"
  ) {
    return {
      title: "Food is Being Prepared",
      subtitle: "Chef is cooking your meal",
      showOtp: true,
    };
  }

  if (s === "CANCELLED" || s === "REJECTED") {
    return {
      title: s === "REJECTED" ? "Order Rejected" : "Order Cancelled",
      subtitle:
        s === "REJECTED"
          ? "The restaurant could not accept your order."
          : "This order has been cancelled.",
      showOtp: false,
    };
  }

  return {
    title: "Order Received",
    subtitle: "Waiting for kitchen confirmation",
    showOtp: false,
  };
}

export default function OrderTrackingAndDetailsPage() {
  const params = useParams();
  const orderId = (params?.id as string) || "";

  const [order, setOrder] = useState<Order | null>(() => {
    if (typeof window !== "undefined") {
      return findOrderInStorage(orderId);
    }
    return null;
  });

  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== "undefined" && findOrderInStorage(orderId)) {
      return false;
    }
    return true;
  });

  const [error, setError] = useState<string>("");

  // Synchronous cache lookup on mount and 2000ms safety timeout
  useEffect(() => {
    if (typeof window === "undefined") return;

    const cached = findOrderInStorage(orderId);
    if (cached) {
      setOrder(cached);
      setLoading(false);
    }

    const safetyTimer = setTimeout(() => {
      setLoading(false);
    }, 2000);

    return () => clearTimeout(safetyTimer);
  }, [orderId]);

  const loadOrder = useCallback(async () => {
    const isInvalidId =
      !orderId ||
      orderId === "undefined" ||
      orderId === "null" ||
      orderId === "last" ||
      orderId === "latest";

    if (
      order &&
      !isInvalidId &&
      (order._id === orderId ||
        (order as unknown as { id?: string }).id === orderId ||
        order._id?.toLowerCase().endsWith(orderId.toLowerCase()) ||
        orderId.toLowerCase().endsWith(order._id?.toLowerCase() || ""))
    ) {
      setLoading(false);
      return;
    }

    const cached = findOrderInStorage(orderId);
    if (cached) {
      setOrder(cached);
      setError("");
      setLoading(false);
      if (isInvalidId) return;
    }

    if (isInvalidId) {
      setLoading(false);
      if (!cached) {
        setError("Order not found.");
      }
      return;
    }

    try {
      const data = await getOrderById(orderId);
      if (data) {
        setOrder(data);
        setError("");
      }
    } catch (err) {
      const fallback = findOrderInStorage(orderId);
      if (fallback) {
        setOrder(fallback);
        setError("");
        setLoading(false);
        return;
      }

      if (err instanceof AuthHttpError && err.status === 401) {
        return;
      }

      if (err instanceof AuthHttpError && err.status === 404) {
        setError("Order not found.");
        return;
      }

      setError(
        err instanceof Error ? err.message : "Unable to load order details."
      );
    } finally {
      setLoading(false);
    }
  }, [orderId, order]);

  useEffect(() => {
    if (orderId && orderId !== "undefined" && orderId !== "null") {
      loadOrder();
    }
  }, [orderId, loadOrder]);

  const normalizedStatus = (order?.status || "").toUpperCase().replace(/[-\s]/g, "_").trim();
  const isOrderActive =
    order != null &&
    normalizedStatus !== "DELIVERED" &&
    normalizedStatus !== "COMPLETED" &&
    normalizedStatus !== "CANCELLED" &&
    normalizedStatus !== "REJECTED";

  usePolling(loadOrder, 5000, {
    enabled: Boolean(orderId) && orderId !== "undefined" && orderId !== "last" && isOrderActive,
    runImmediately: false,
  });

  if (loading) {
    return (
      <main className="min-h-screen bg-gray-50 px-4 py-12 flex items-center justify-center font-sans">
        <div className="flex flex-col items-center justify-center p-8 bg-white rounded-3xl shadow-sm border border-stone-200/80 max-w-md w-full text-center">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-stone-200 border-t-orange-600" />
          <p className="mt-4 text-sm font-medium text-stone-600">Loading order details...</p>
        </div>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="min-h-screen bg-gray-50 px-4 py-12 flex items-center justify-center font-sans">
        <div className="p-8 text-center bg-white rounded-3xl shadow-sm border border-stone-200/80 max-w-md w-full">
          <div className="text-4xl mb-3">📦</div>
          <h1 className="text-lg font-bold text-gray-900">Order Details Unavailable</h1>
          <p className="mt-2 text-sm text-gray-500">
            {error || "We couldn't retrieve this order's details. It may still be syncing or was not found."}
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href={ROUTES.ORDERS}
              className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl font-medium text-sm transition text-center shadow-sm"
            >
              Back to Orders
            </Link>
            <Link
              href={ROUTES.HOME}
              className="px-5 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl font-medium text-sm transition text-center"
            >
              Return to Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const receiptId = (
    order._id ||
    (order as unknown as { id?: string }).id ||
    orderId ||
    ""
  )
    .slice(-8)
    .toUpperCase();

  const isDelivered = normalizedStatus === "DELIVERED" || normalizedStatus === "COMPLETED";
  const { title: statusTitle, subtitle: statusSubtitle, showOtp } = getStatusHeroDetails(order.status);

  const rawOtp =
    order.delivery_otp ??
    (order as unknown as { handover_otp?: string | number })?.handover_otp;
  const formattedOtp =
    rawOtp != null && String(rawOtp).trim() !== ""
      ? String(rawOtp).padStart(4, "0")
      : "----";

  const eta = order.estimated_delivery || order.estimated_time || "15–20 mins";

  const restaurant =
    order.restaurant_info ||
    order.restaurant ||
    {};
  const restaurantName =
    (restaurant as { name?: string })?.name || order.restaurant_name || "Campus Canteen";
  const restaurantAddress =
    (restaurant as { address?: string })?.address ||
    (restaurant as { stall_location?: string })?.stall_location ||
    order.address?.split(",")[0]?.trim() ||
    "Campus Canteen Counter";
  const restaurantPhone =
    (restaurant as { phone?: string })?.phone || order.restaurant_phone;

  const runner =
    order.delivery_partner ||
    (order as unknown as { runner?: { name?: string; phone?: string; vehicle?: string } })?.runner;

  const items = Array.isArray(order.items) ? order.items : [];

  const computedSubtotal =
    items.length > 0
      ? items.reduce(
          (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
          0
        )
      : Number(order.items_subtotal || order.food_subtotal || 0);

  const breakdown = order.pricing_breakdown as
    | {
        appSubtotal?: number;
        food_subtotal?: number;
        gstAmount?: number;
        restaurant_gst?: number;
        platformTechFee?: number;
        platform_fee?: number;
        deliveryFee?: number;
        delivery_fee?: number;
        tip_amount?: number;
      }
    | undefined;

  const subtotal = computedSubtotal;
  const isTakeaway = order.delivery_type === "COUNTER_TAKEAWAY";

  const deliveryFee =
    order.delivery_fee != null
      ? Number(order.delivery_fee)
      : breakdown?.deliveryFee ??
        breakdown?.delivery_fee ??
        (isTakeaway ? 0 : 15);

  const platformFee =
    order.platform_fee != null
      ? Number(order.platform_fee)
      : breakdown?.platformTechFee ??
        breakdown?.platform_fee ??
        (isTakeaway ? 2 : 3);

  const gst =
    order.gst != null
      ? Number(order.gst)
      : order.restaurant_gst != null
      ? Number(order.restaurant_gst)
      : breakdown?.gstAmount ??
        breakdown?.restaurant_gst ??
        Number((subtotal * 0.05).toFixed(2));

  const tip = Number(order.tip_amount ?? breakdown?.tip_amount ?? 0);
  const discountAmount = Number(order.discount_amount ?? 0);

  const isCash =
    order.payment_method?.toLowerCase().includes("cash") ||
    order.payment_method?.toUpperCase() === "COD";

  const theoreticalTotal = Number(
    (subtotal + gst + platformFee + deliveryFee + tip - discountAmount).toFixed(2)
  );

  const codInfo = isCash ? calculateCodRounding(theoreticalTotal) : null;
  const totalPaid =
    order.total ?? order.total_amount ?? (codInfo ? codInfo.roundedTotal : theoreticalTotal);

  const landmark = (order as unknown as { landmark?: string })?.landmark;
  const instructions =
    (order as unknown as { delivery_instructions?: string; instructions?: string })?.delivery_instructions ||
    (order as unknown as { instructions?: string })?.instructions;

  return (
    <main className="min-h-screen bg-gray-50 pb-20 font-sans text-stone-900">
      <div className="mx-auto max-w-xl px-4 py-4 sm:px-6">
        {/* 1. Header Navigation */}
        <header className="flex items-center justify-between py-2 border-b border-stone-200/60 mb-4">
          <Link
            href={ROUTES.ORDERS}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 transition hover:text-orange-600 min-h-[44px]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Orders</span>
          </Link>
          <span className="text-xs font-mono font-bold text-stone-600 bg-white px-2.5 py-1 rounded-full border border-stone-200 shadow-2xs">
            #{receiptId}
          </span>
        </header>

        {/* 2. Live Status & ETA Hero Card */}
        <section className="relative overflow-hidden rounded-3xl bg-zinc-900 text-white p-5 sm:p-6 shadow-md border border-zinc-800">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-800/80 px-2.5 py-1 text-[11px] font-medium text-zinc-300 border border-zinc-700/60 backdrop-blur-xs">
              <span className={`h-1.5 w-1.5 rounded-full ${isDelivered ? "bg-emerald-400" : "bg-emerald-400 animate-pulse"}`} />
              {isDelivered ? "Delivered" : "Live Tracking"}
            </span>
            <span className="text-xs font-mono text-zinc-400">
              #{receiptId}
            </span>
          </div>

          <div className="mt-3">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              {statusTitle}
            </h1>
            <p className="text-xs text-zinc-400 mt-1 sm:text-sm">
              {statusSubtitle}
            </p>
          </div>

          {!isDelivered && (
            <div className="mt-4 pt-3 border-t border-zinc-800/80 flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs text-zinc-400">Estimated Delivery:</span>
              <span className="text-xs font-bold text-orange-400 bg-orange-500/10 px-2.5 py-1 rounded-lg border border-orange-500/20">
                {eta}
              </span>
            </div>
          )}
        </section>

        {/* 3. 4-Digit Delivery OTP Card (Prominent) */}
        {showOtp && (
          <section className="mt-4 rounded-3xl border border-orange-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
                  Delivery OTP
                </p>
                <p className="text-xs text-stone-500 mt-0.5">
                  Share this OTP with courier at delivery
                </p>
              </div>
              <div>
                <span className="tracking-widest text-2xl font-black text-orange-600 bg-orange-50 px-4 py-2 rounded-xl border border-orange-200">
                  {order.delivery_otp || "----"}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* 4. Streamlined 4-Stage Stepper (OrderTimeline.tsx) */}
        <section className="mt-4 rounded-3xl border border-stone-200/80 bg-white p-5 sm:p-6 shadow-sm">
          <div className="mb-4">
            <h2 className="text-base font-bold text-stone-900">
              Order Progress
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Follow each step of your delivery.
            </p>
          </div>
          <OrderTimeline
            status={order.status}
            outletName={restaurantName}
            dropLocation={order.hostel_block || order.address}
          />
        </section>

        {/* 5. Runner / Courier Card (Conditional) */}
        {runner && (runner.name || runner.phone) && (
          <section className="mt-4 rounded-3xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-2xl text-orange-600">
                  🛵
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600 bg-orange-50 px-2 py-0.5 rounded-md border border-orange-200">
                    Campus Runner
                  </span>
                  <h3 className="mt-1 text-base font-bold text-stone-900">
                    {runner.name || "Campus Courier"}
                  </h3>
                  {(runner.vehicle || (runner as { vehicle_number?: string }).vehicle_number) && (
                    <p className="text-xs text-stone-500 mt-0.5">
                      Vehicle: {runner.vehicle || (runner as { vehicle_number?: string }).vehicle_number}
                    </p>
                  )}
                </div>
              </div>
              {runner.phone && (
                <a
                  href={`tel:${runner.phone}`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white px-4 py-2.5 text-sm font-semibold shadow-sm transition active:scale-95 cursor-pointer"
                >
                  <Phone className="h-4 w-4" />
                  <span>Call</span>
                </a>
              )}
            </div>
          </section>
        )}

        {/* 6. Integrated Order Items & Bill Breakdown */}
        {/* Canteen Information */}
        <section className="mt-4 rounded-3xl border border-stone-200/80 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-xl text-orange-600">
                🏪
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-stone-400 uppercase tracking-wider">Canteen</p>
                <h3 className="text-base font-bold text-stone-900 truncate">{restaurantName}</h3>
                <p className="text-xs text-stone-500 mt-0.5 flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                  <span className="truncate">{restaurantAddress}</span>
                </p>
              </div>
            </div>
            {restaurantPhone && (
              <a
                href={`tel:${restaurantPhone}`}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 px-3.5 py-2 text-xs font-semibold transition"
              >
                📞 Call
              </a>
            )}
          </div>
        </section>

        {/* Delivery Address */}
        <section className="mt-4 rounded-3xl border border-stone-200/80 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <MapPin className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-bold text-stone-900">Delivery Address</h3>
          </div>

          <div className="rounded-2xl bg-stone-50 p-4 space-y-2.5 text-xs">
            <div>
              <span className="font-semibold text-stone-400 uppercase tracking-wider text-[10px]">Building:</span>
              <p className="font-bold text-stone-800 text-sm mt-0.5">
                🏢 {order.hostel_block || order.address?.split(",")[0]?.trim() || "Campus Drop Location"}
              </p>
            </div>

            <div>
              <span className="font-semibold text-stone-400 uppercase tracking-wider text-[10px]">Room / Flat / Address:</span>
              <p className="font-medium text-stone-700 leading-relaxed mt-0.5">
                {order.address}
              </p>
            </div>

            {landmark && (
              <div>
                <span className="font-semibold text-stone-400 uppercase tracking-wider text-[10px]">Landmark:</span>
                <p className="font-medium text-stone-700 mt-0.5">
                  📍 {landmark}
                </p>
              </div>
            )}

            {instructions && (
              <div>
                <span className="font-semibold text-stone-400 uppercase tracking-wider text-[10px]">Instructions:</span>
                <p className="font-medium text-stone-700 mt-0.5">
                  📝 {instructions}
                </p>
              </div>
            )}

            <div className="pt-2 border-t border-stone-200/60 flex items-center justify-between text-stone-600">
              <span>Recipient: <strong className="text-stone-900">{order.customer_name}</strong></span>
              <span>Phone: <strong className="text-stone-900">{order.phone}</strong></span>
            </div>
          </div>
        </section>

        {/* Itemized List of Dishes */}
        <section className="mt-4 rounded-3xl border border-stone-200/80 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-stone-900">Ordered Items</h3>
            <span className="text-xs font-semibold text-stone-500">
              {items.length} {items.length === 1 ? "item" : "items"}
            </span>
          </div>

          <div className="divide-y divide-stone-100">
            {items.map((item, idx) => {
              const calibratedPrice = getCalibratedAppPrice(item.price);
              const itemTotal = calibratedPrice * (item.quantity || 1);

              return (
                <div
                  key={item.id ? `${item.id}-${idx}` : `item-${idx}`}
                  className="flex items-center gap-3.5 py-3.5 first:pt-0 last:pb-0"
                >
                  {item.image ? (
                    <Image
                      src={item.image}
                      alt={item.name}
                      width={56}
                      height={56}
                      className="h-14 w-14 shrink-0 rounded-xl object-cover"
                      unoptimized={item.image.startsWith("http")}
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-2xl">
                      🍽️
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-stone-900 text-sm truncate">{item.name}</p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {item.quantity} × ₹{calibratedPrice}
                    </p>
                  </div>
                  <p className="text-sm font-extrabold text-stone-900">
                    ₹{itemTotal}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bill Breakdown */}
        <section className="mt-4 rounded-3xl border border-stone-200/80 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-stone-900">Bill Breakdown</h3>
            <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-stone-700 border border-stone-200">
              {isCash ? "💵 COD" : "💳 UPI"}
            </span>
          </div>

          <div className="space-y-2.5 text-xs text-stone-600">
            <div className="flex items-center justify-between">
              <span>Subtotal</span>
              <span className="font-semibold text-stone-900">₹{formatINR(subtotal)}</span>
            </div>

            <div className="flex items-center justify-between">
              <span>Delivery Charge</span>
              <span className="font-semibold text-stone-900">
                {deliveryFee === 0 ? "FREE" : `₹${formatINR(deliveryFee)}`}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span>Platform Fee</span>
              <span className="font-semibold text-stone-900">₹{formatINR(platformFee)}</span>
            </div>

            {gst > 0 && (
              <div className="flex items-center justify-between text-stone-500">
                <span>GST (5%)</span>
                <span className="font-medium text-stone-800">₹{formatINR(gst)}</span>
              </div>
            )}

            {tip > 0 && (
              <div className="flex items-center justify-between text-emerald-600 font-medium">
                <span>Courier Tip</span>
                <span>₹{formatINR(tip)}</span>
              </div>
            )}

            {discountAmount > 0 && (
              <div className="flex items-center justify-between text-emerald-600 font-medium">
                <span>Discount</span>
                <span>-₹{formatINR(discountAmount)}</span>
              </div>
            )}

            <div className="pt-3 border-t border-stone-200 flex items-center justify-between text-stone-900">
              <div>
                <span className="text-sm font-bold">Total Paid</span>
                <p className="text-[10px] text-stone-400">Inclusive of all taxes & fees</p>
              </div>
              <span className="text-xl font-black text-orange-600">
                ₹{formatINR(totalPaid)}
              </span>
            </div>
          </div>
        </section>

        {/* 7. Post-Delivery Review / Actions */}
        {isDelivered && (
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <Link
              href={
                order.restaurant_slug
                  ? restaurantDetailsPath(order.restaurant_slug)
                  : ROUTES.RESTAURANTS
              }
              className="min-h-[44px] flex-1 inline-flex items-center justify-center rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm px-5 py-2.5 shadow-sm transition text-center"
            >
              Order Again
            </Link>
            {!order.review_submitted ? (
              <ReviewModal
                orderId={orderId}
                restaurantEmail={order.restaurant_email}
                deliveryPartnerPhone={runner?.phone || ""}
                customerName={order.customer_name}
                onSuccess={loadOrder}
              />
            ) : (
              <span className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-stone-100 text-stone-500 font-semibold text-sm px-5 py-2.5">
                ✓ Reviewed
              </span>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
