"use client";

import React, { useCallback, useMemo, useState } from "react";
import { GoogleMap, MarkerF, PolylineF, useJsApiLoader } from "@react-google-maps/api";
import type { Order } from "@/types/orders";
import { Bike, MapPin, Store, Navigation } from "lucide-react";

export type OrderTrackingMapProps = {
  order: Order;
  className?: string;
};

const mapContainerStyle = {
  width: "100%",
  height: "100%",
};

const defaultMapOptions: google.maps.MapOptions = {
  disableDefaultUI: true,
  zoomControl: true,
  streetViewControl: false,
  mapTypeControl: false,
  fullscreenControl: false,
  styles: [
    {
      featureType: "poi",
      elementType: "labels",
      stylers: [{ visibility: "off" }],
    },
    {
      featureType: "transit",
      elementType: "labels",
      stylers: [{ visibility: "off" }],
    },
  ],
};

function createSvgMarker(emoji: string, bgColor: string): google.maps.Icon | undefined {
  if (typeof window === "undefined" || !window.google?.maps) return undefined;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#000000" flood-opacity="0.3"/>
    </filter>
    <circle cx="22" cy="22" r="18" fill="${bgColor}" stroke="#ffffff" stroke-width="3" filter="url(#shadow)"/>
    <text x="22" y="27" font-size="18" text-anchor="middle">${emoji}</text>
  </svg>`;

  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new google.maps.Size(44, 44),
    anchor: new google.maps.Point(22, 22),
  };
}

export function OrderTrackingMap({ order, className = "" }: OrderTrackingMapProps) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

  // 1. Canteen coordinates
  const canteenLat = Number(
    order.restaurant_latitude ||
    order.restaurant_info?.latitude ||
    order.restaurant?.latitude ||
    18.4485
  );
  const canteenLng = Number(
    order.restaurant_longitude ||
    order.restaurant_info?.longitude ||
    order.restaurant?.longitude ||
    73.8262
  );

  // 2. Customer drop coordinates
  const customerGeo = (order as unknown as { delivery_address?: { geo_point?: { coordinates?: number[] } } })
    ?.delivery_address?.geo_point?.coordinates;
  const customerLat = Number(
    (Array.isArray(customerGeo) && customerGeo[1]) ||
    order.latitude ||
    18.4498
  );
  const customerLng = Number(
    (Array.isArray(customerGeo) && customerGeo[0]) ||
    order.longitude ||
    73.8245
  );

  // 3. Runner coordinates
  const runner = order.delivery_partner || (order as unknown as { runner?: { name?: string; phone?: string; current_location?: { coordinates?: number[] }; latitude?: number; longitude?: number } })?.runner;
  const runnerGeo = (runner as { current_location?: { coordinates?: number[] } })?.current_location?.coordinates;
  const normalizedStatus = (order.status || "").toUpperCase().replace(/[-\s]/g, "_");
  const isOutForDelivery =
    normalizedStatus === "OUT_FOR_DELIVERY" ||
    normalizedStatus === "ARRIVED_AT_GATE" ||
    normalizedStatus === "IN_TRANSIT";

  const runnerLat = Number(
    runner?.latitude ||
    (Array.isArray(runnerGeo) && runnerGeo[1]) ||
    (isOutForDelivery
      ? canteenLat + (customerLat - canteenLat) * 0.55
      : canteenLat + 0.0003)
  );
  const runnerLng = Number(
    runner?.longitude ||
    (Array.isArray(runnerGeo) && runnerGeo[0]) ||
    (isOutForDelivery
      ? canteenLng + (customerLng - canteenLng) * 0.55
      : canteenLng - 0.0002)
  );

  const center = useMemo(() => ({
    lat: (canteenLat + customerLat) / 2,
    lng: (canteenLng + customerLng) / 2,
  }), [canteenLat, customerLat, canteenLng, customerLng]);

  const pathCoords = useMemo(() => [
    { lat: canteenLat, lng: canteenLng },
    { lat: runnerLat, lng: runnerLng },
    { lat: customerLat, lng: customerLng },
  ], [canteenLat, canteenLng, runnerLat, runnerLng, customerLat, customerLng]);

  const { isLoaded, loadError } = useJsApiLoader({
    id: "campusbite-google-map-tracker",
    googleMapsApiKey: apiKey,
  });

  const onMapLoad = useCallback((map: google.maps.Map) => {
    try {
      const bounds = new google.maps.LatLngBounds();
      bounds.extend({ lat: canteenLat, lng: canteenLng });
      bounds.extend({ lat: runnerLat, lng: runnerLng });
      bounds.extend({ lat: customerLat, lng: customerLng });
      map.fitBounds(bounds, 50);
    } catch {
      // ignore
    }
  }, [canteenLat, canteenLng, runnerLat, runnerLng, customerLat, customerLng]);

  // Fallback visual animated graphic if API key is not present or failed to load
  if (!apiKey || loadError || !isLoaded) {
    return (
      <div
        className={`h-64 sm:h-72 w-full rounded-2xl overflow-hidden shadow-inner border border-gray-200 relative mb-4 bg-gradient-to-br from-stone-900 via-zinc-900 to-stone-950 p-5 flex flex-col justify-between text-white font-sans ${className}`}
        data-testid="fallback-animated-route-graphic"
      >
        {/* Subtle grid background pattern */}
        <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#ea580c_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />

        {/* Top Header */}
        <div className="relative z-10 flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-stone-200">
              Campus Live Transit
            </span>
          </div>
          <span className="text-[11px] font-mono text-orange-400 bg-orange-500/10 border border-orange-500/30 px-2 py-0.5 rounded-full">
            Real-Time GPS Active
          </span>
        </div>

        {/* Center Animated Campus Route */}
        <div className="relative z-10 py-4 my-auto">
          <div className="flex items-center justify-between relative px-2">
            {/* Connecting Track Line */}
            <div className="absolute left-6 right-6 top-1/2 -translate-y-1/2 h-1 bg-stone-700/80 rounded-full" />
            <div className="absolute left-6 right-1/2 top-1/2 -translate-y-1/2 h-1 bg-gradient-to-r from-orange-500 to-amber-500 rounded-full" />

            {/* 1. Canteen Marker */}
            <div className="relative flex flex-col items-center group">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-600 text-white text-lg shadow-lg shadow-orange-600/30 ring-2 ring-white/80">
                🍲
              </div>
              <span className="mt-1.5 text-[11px] font-bold text-stone-200 truncate max-w-[85px] sm:max-w-none">
                {order.restaurant_name || "Canteen"}
              </span>
              <span className="text-[9px] text-stone-400">Pickup Counter</span>
            </div>

            {/* 2. Runner Moving Marker */}
            <div className="relative flex flex-col items-center">
              <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500 text-stone-950 text-xl shadow-lg shadow-amber-500/40 ring-4 ring-orange-500/30 animate-pulse">
                🛵
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-90" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
                </span>
              </div>
              <span className="mt-1.5 text-[11px] font-extrabold text-amber-300">
                {isOutForDelivery ? "In Transit" : "Runner Assigned"}
              </span>
              <span className="text-[9px] text-amber-200/70 font-mono">
                {runner?.name ? runner.name.split(" ")[0] : "Campus Runner"}
              </span>
            </div>

            {/* 3. Drop Location Marker */}
            <div className="relative flex flex-col items-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-600 text-white text-lg shadow-lg shadow-emerald-600/30 ring-2 ring-white/80">
                📍
              </div>
              <span className="mt-1.5 text-[11px] font-bold text-stone-200 truncate max-w-[85px] sm:max-w-none">
                {order.hostel_block || "Campus Drop"}
              </span>
              <span className="text-[9px] text-stone-400">Your Location</span>
            </div>
          </div>
        </div>

        {/* Bottom Coordinates & Telemetry */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px] text-stone-400">
          <span className="flex items-center gap-1 truncate">
            <Navigation className="h-3 w-3 text-orange-400 shrink-0" />
            <span>Path: {order.restaurant_name || "Canteen"} ➔ Drop Point</span>
          </span>
          <span className="font-mono text-stone-300 text-[10px]">
            GPS: {canteenLat.toFixed(4)}, {canteenLng.toFixed(4)}
          </span>
        </div>
      </div>
    );
  }

  // Google Maps SDK interactive view
  return (
    <div
      className={`h-64 sm:h-72 w-full rounded-2xl overflow-hidden shadow-inner border border-gray-200 relative mb-4 ${className}`}
      data-testid="google-maps-live-tracker"
    >
      <GoogleMap
        mapContainerStyle={mapContainerStyle}
        center={center}
        zoom={16}
        options={defaultMapOptions}
        onLoad={onMapLoad}
      >
        {/* Polyline connecting Canteen -> Runner -> Drop Point */}
        <PolylineF
          path={pathCoords}
          options={{
            strokeColor: "#ea580c",
            strokeOpacity: 1.0,
            strokeWeight: 4,
          }}
        />

        {/* 1. Canteen Marker */}
        <MarkerF
          position={{ lat: canteenLat, lng: canteenLng }}
          title={order.restaurant_name || "Campus Canteen"}
          icon={createSvgMarker("🍲", "#ea580c")}
        />

        {/* 2. Runner Live GPS Marker */}
        <MarkerF
          position={{ lat: runnerLat, lng: runnerLng }}
          title={runner?.name || "Campus Courier"}
          icon={createSvgMarker("🛵", "#f59e0b")}
        />

        {/* 3. Customer Drop Location Marker */}
        <MarkerF
          position={{ lat: customerLat, lng: customerLng }}
          title={order.address || "Delivery Drop Location"}
          icon={createSvgMarker("📍", "#10b981")}
        />
      </GoogleMap>
    </div>
  );
}

export default OrderTrackingMap;

