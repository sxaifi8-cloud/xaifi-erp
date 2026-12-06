// File: app/delivery/page.tsx
"use client";

import React, { useEffect, useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  Truck,
  MapPin,
  Phone,
  CheckCircle2,
  ArrowLeft,
  RefreshCw,
} from "lucide-react";

interface DeliveryOrderRow {
  id: string;
  customer_name: string | null;
  customer_phone: string | null;
  delivery_zone: string | null;
  delivery_address: string | null;
  order_channel: string | null;
  order_status: string | null;
  total: number | null;
  paid_amount: number | null;
  rider_id: string | null;
  created_at: string;
}

interface RiderProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string | null;
}

const STATUS_FLOW = [
  "booked",
  "packed",
  "out_for_delivery",
  "delivered",
  "cancelled",
];

export default function DeliveryDispatchPage() {
  const supabase = useMemo(() => createClient(), []);

  const [orders, setOrders] = useState<DeliveryOrderRow[]>([]);
  const [riders, setRiders] = useState<RiderProfile[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("active");
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadDispatchData = useCallback(async () => {
    setLoading(true);
    const [ordersRes, ridersRes] = await Promise.all([
      supabase
        .from("sales")
        .select(
          "id, customer_name, customer_phone, delivery_zone, delivery_address, order_channel, order_status, total, paid_amount, rider_id, created_at"
        )
        .eq("transaction_type", "sale")
        .order("created_at", { ascending: false }),
      supabase
        .from("profiles")
        .select("id, full_name, email, role")
        .in("role", [
          "rider",
          "delivery",
          "staff",
          "manager",
          "admin",
          "owner",
        ]),
    ]);

    setOrders((ordersRes.data as DeliveryOrderRow[]) ?? []);
    setRiders((ridersRes.data as RiderProfile[]) ?? []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadDispatchData();
  }, [loadDispatchData]);

  async function updateOrder(
    orderId: string,
    patch: Partial<{
      order_status: string;
      rider_id: string | null;
      delivered_at: string | null;
    }>
  ) {
    setUpdatingId(orderId);
    setFeedback(null);

    const { error } = await supabase
      .from("sales")
      .update(patch)
      .eq("id", orderId);

    setUpdatingId(null);

    if (error) {
      setFeedback(`Error updating order: ${error.message}`);
      return;
    }

    setOrders((prev) =>
      prev.map((row) => (row.id === orderId ? { ...row, ...patch } : row))
    );
    setFeedback("Order dispatch status updated.");
  }

  const visibleOrders = useMemo(() => {
    return orders.filter((o) => {
      const st = (o.order_status || "booked").toLowerCase();
      if (statusFilter === "all") return true;
      if (statusFilter === "active") {
        return st !== "delivered" && st !== "cancelled";
      }
      return st === statusFilter;
    });
  }, [orders, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
            <Truck className="h-5 w-5 text-indigo-600" />
            <span>Delivery Dispatch Board</span>
          </h1>
          <p className="text-xs text-slate-500">
            Assign riders and update delivery progress across booked and
            storefront orders
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadDispatchData}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <Link
            href="/order-booking"
            className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            + Book Order
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-900">
          <CheckCircle2 className="h-4 w-4 text-indigo-600" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "active", label: "Active Deliveries" },
          { key: "booked", label: "Booked" },
          { key: "packed", label: "Packed" },
          { key: "out_for_delivery", label: "Out for Delivery" },
          { key: "delivered", label: "Delivered" },
          { key: "all", label: "All Orders" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              statusFilter === tab.key
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No orders match the selected filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleOrders.map((order) => {
            const currentStatus = (order.order_status || "booked").toLowerCase();
            const isBusy = updatingId === order.id;

            return (
              <div
                key={order.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-indigo-700">
                      {order.order_channel || "order"} · #{order.id.slice(0, 8)}
                    </span>
                    <h2 className="mt-1 text-base font-extrabold text-slate-900">
                      {order.customer_name || "Customer"}
                    </h2>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-extrabold text-emerald-700">
                      {Number(order.total || 0).toFixed(2)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Paid: {Number(order.paid_amount || 0).toFixed(2)}
                    </p>
                  </div>
                </div>

                <div className="space-y-1 text-xs text-slate-600">
                  {order.customer_phone && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      <span>{order.customer_phone}</span>
                    </p>
                  )}
                  <p className="flex items-start gap-1.5">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>
                      {order.delivery_zone ? `[${order.delivery_zone}] ` : ""}
                      {order.delivery_address || "No address provided"}
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Assigned Rider
                    </label>
                    <select
                      disabled={isBusy}
                      value={order.rider_id || ""}
                      onChange={(e) =>
                        updateOrder(order.id, {
                          rider_id: e.target.value || null,
                        })
                      }
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                    >
                      <option value="">Unassigned</option>
                      {riders.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.full_name || r.email || r.id.slice(0, 8)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Delivery Status
                    </label>
                    <select
                      disabled={isBusy}
                      value={currentStatus}
                      onChange={(e) => {
                        const nextStatus = e.target.value;
                        updateOrder(order.id, {
                          order_status: nextStatus,
                          delivered_at:
                            nextStatus === "delivered"
                              ? new Date().toISOString()
                              : null,
                        });
                      }}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-900"
                    >
                      {STATUS_FLOW.map((st) => (
                        <option key={st} value={st}>
                          {st.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}