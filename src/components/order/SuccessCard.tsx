"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

export interface SuccessCardProps {
  orderId?: string;
}

export default function SuccessCard({ orderId: initialOrderId }: SuccessCardProps) {
  const searchParams = useSearchParams();
  const [resolvedOrderId, setResolvedOrderId] = useState<string>(initialOrderId || "");

  useEffect(() => {
    if (initialOrderId && initialOrderId.trim() && initialOrderId !== "undefined" && initialOrderId !== "null") {
      setResolvedOrderId(initialOrderId.trim());
      return;
    }

    const fromQuery = searchParams.get("orderId");
    if (fromQuery && fromQuery.trim() && fromQuery !== "undefined" && fromQuery !== "null") {
      setResolvedOrderId(fromQuery.trim());
      return;
    }

    if (typeof window !== "undefined") {
      try {
        const lastRaw = localStorage.getItem("cb_last_order");
        if (lastRaw) {
          const last = JSON.parse(lastRaw);
          const id = last?._id || last?.id;
          if (id) {
            setResolvedOrderId(String(id));
            return;
          }
        }
        const activeId = localStorage.getItem("cb_active_order_id");
        if (activeId && activeId !== "undefined" && activeId !== "null") {
          setResolvedOrderId(activeId);
        }
      } catch {
        // ignore
      }
    }
  }, [initialOrderId, searchParams]);

  const targetOrderId = resolvedOrderId || "last";

  return (
    <div className="w-full max-w-xl rounded-3xl border border-stone-200 bg-white p-8 sm:p-10 text-center shadow-lg animate-in fade-in zoom-in-95 duration-300 font-sans">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-emerald-100 text-5xl">
        🎉
      </div>

      <h1 className="mt-6 text-3xl font-extrabold text-stone-900 sm:text-4xl">
        Order Placed Successfully!
      </h1>

      {resolvedOrderId ? (
        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1 text-xs font-bold text-amber-800 border border-amber-200">
          <span>Order ID:</span>
          <span className="font-mono text-amber-900">
            #{resolvedOrderId.slice(-8).toUpperCase()}
          </span>
        </div>
      ) : null}

      <p className="mt-4 text-sm text-stone-600">
        Thank you for ordering with CampusBite. Your canteen is actively preparing your items.
      </p>

      {/* Primary CTA and Secondary Link */}
      <div className="mt-8 flex flex-col items-center gap-2 w-full">
        <Link
          className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3.5 px-6 rounded-xl shadow-lg shadow-orange-600/30 transition text-center flex items-center justify-center gap-2"
          href={`/orders/${targetOrderId}`}
        >
          <span>📍</span> Track Order & View Details
        </Link>

        <Link
          className="text-xs font-semibold text-gray-500 hover:text-gray-800 text-center py-2 transition"
          href="/menu"
        >
          Order More Items →
        </Link>
      </div>
    </div>
  );
}
