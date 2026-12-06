"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  ClipboardList,
  Search,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";

interface ProductRow {
  id: string;
  name: string;
  brand: string | null;
  category: string | null;
  sell_price: number | null;
  qty_on_hand: number | null;
  image_url: string | null;
}

interface PartyRow {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
}

interface CartLine {
  product: ProductRow;
  qty: number;
}

export default function OrderBookingPage() {
  const supabase = useMemo(() => createClient(), []);

  const [products, setProducts] = useState<ProductRow[]>([]);
  const [parties, setParties] = useState<PartyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [selectedPartyId, setSelectedPartyId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryZone, setDeliveryZone] = useState("D Ground");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [discount, setDiscount] = useState("0");
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [notes, setNotes] = useState("");

  const [cart, setCart] = useState<CartLine[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadData() {
      setLoading(true);
      const [prodRes, partyRes] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, brand, category, sell_price, qty_on_hand, image_url")
          .order("name", { ascending: true }),
        supabase
          .from("parties")
          .select("id, name, phone, address")
          .order("name", { ascending: true }),
      ]);

      if (!active) return;
      setProducts((prodRes.data as ProductRow[]) ?? []);
      setParties((partyRes.data as PartyRow[]) ?? []);
      setLoading(false);
    }

    loadData();
    return () => {
      active = false;
    };
  }, [supabase]);

  function handleSelectParty(partyId: string) {
    setSelectedPartyId(partyId);
    const found = parties.find((p) => p.id === partyId);
    if (found) {
      setCustomerName(found.name || "");
      setCustomerPhone(found.phone || "");
      if (found.address && !deliveryAddress) {
        setDeliveryAddress(found.address);
      }
    }
  }

  function addToCart(product: ProductRow) {
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { product, qty: 1 }];
    });
  }

  function updateQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, qty: item.qty + delta }
            : item
        )
        .filter((item) => item.qty > 0)
    );
  }

  function removeItem(productId: string) {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  }

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.brand || "").toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q)
    );
  }, [products, search]);

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + Number(item.product.sell_price || 0) * item.qty,
        0
      ),
    [cart]
  );

  const discountNum = Math.max(0, Number(discount) || 0);
  const deliveryFeeNum = Math.max(0, Number(deliveryFee) || 0);
  const grandTotal = Math.max(0, subtotal - discountNum + deliveryFeeNum);

  async function handleBookOrder(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (cart.length === 0) {
      setErrorMsg("Add at least one product to book an order.");
      return;
    }
    if (!deliveryAddress.trim()) {
      setErrorMsg("Enter a delivery address before booking the order.");
      return;
    }

    setSubmitting(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const { data: saleRow, error: saleErr } = await supabase
        .from("sales")
        .insert({
          transaction_type: "sale",
          party_id: selectedPartyId || null,
          customer_name: customerName.trim() || "Walk-in / Booked Customer",
          customer_phone: customerPhone.trim() || null,
          delivery_zone: deliveryZone.trim() || null,
          delivery_address: deliveryAddress.trim(),
          order_channel: "order_booker",
          fulfillment_type: "delivery",
          order_status: "booked",
          booked_by: user?.id ?? null,
          subtotal,
          discount: discountNum,
          delivery_fee: deliveryFeeNum,
          total: grandTotal,
          paid_amount: 0,
          notes: notes.trim() || null,
        })
        .select("id")
        .single();

      if (saleErr || !saleRow) {
        throw new Error(saleErr?.message || "Failed to create order.");
      }

      const saleItemsPayload = cart.map((item) => {
        const unitPrice = Number(item.product.sell_price || 0);
        return {
          sale_id: saleRow.id,
          product_id: item.product.id,
          product_name: item.product.name,
          qty: item.qty,
          unit_price: unitPrice,
          line_total: unitPrice * item.qty,
        };
      });

      const { error: itemsErr } = await supabase
        .from("sale_items")
        .insert(saleItemsPayload);

      if (itemsErr) {
        throw new Error(itemsErr.message);
      }

      setSuccessMsg(
        `Order booked (#${saleRow.id.slice(0, 8)}) — Total: ${grandTotal.toFixed(2)}`
      );
      setCart([]);
      setNotes("");
      setDiscount("0");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not book order.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
            <ClipboardList className="h-5 w-5 text-indigo-600" />
            <span>Order Booking Desk</span>
          </h1>
          <p className="text-xs text-slate-500">
            Book customer delivery orders and queue them for dispatch
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/delivery"
            className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            Open Delivery Dispatch →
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

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Product Picker (Left 7 cols) */}
        <div className="space-y-4 lg:col-span-7">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product by name, brand, or category..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900"
            />
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredProducts.map((product) => (
                <div
                  key={product.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {product.image_url ? (
                      <img
                        src={product.image_url}
                        alt={product.name}
                        className="h-12 w-12 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xs font-bold text-slate-500">
                        IMG
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {product.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {product.brand || "General"} · Stock:{" "}
                        {Number(product.qty_on_hand || 0)}
                      </p>
                      <p className="mt-0.5 text-xs font-extrabold text-indigo-700">
                        {Number(product.sell_price || 0).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => addToCart(product)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Order Ticket & Delivery Form (Right 5 cols) */}
        <form
          onSubmit={handleBookOrder}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5"
        >
          <h2 className="text-base font-bold text-slate-900">
            Order & Delivery Details
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Existing Party / Customer
              </label>
              <select
                value={selectedPartyId}
                onChange={(e) => handleSelectParty(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              >
                <option value="">-- Select or type new --</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.phone ? `(${p.phone})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Delivery Area / Zone
              </label>
              <input
                type="text"
                value={deliveryZone}
                onChange={(e) => setDeliveryZone(e.target.value)}
                placeholder="e.g. D Ground, Kohinoor"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Customer Name
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer / Shop name"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Phone Number
              </label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="0300-0000000"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Delivery Address *
            </label>
            <input
              type="text"
              required
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="Street, house/shop number, landmark"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          {/* Selected Items */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-xs font-bold text-slate-700">
              Booked Items ({cart.length})
            </p>
            {cart.length === 0 ? (
              <p className="py-3 text-center text-xs text-slate-400">
                No items added yet.
              </p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {cart.map(({ product, qty }) => (
                  <div
                    key={product.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white p-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-slate-900">
                        {product.name}
                      </p>
                      <p className="text-slate-500">
                        {Number(product.sell_price || 0).toFixed(2)} × {qty} ={" "}
                        <span className="font-semibold text-slate-800">
                          {(Number(product.sell_price || 0) * qty).toFixed(2)}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateQty(product.id, -1)}
                        className="rounded-md border border-slate-200 p-1 hover:bg-slate-100"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center font-bold">{qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(product.id, 1)}
                        className="rounded-md border border-slate-200 p-1 hover:bg-slate-100"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(product.id)}
                        className="rounded-md p-1 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Discount
              </label>
              <input
                type="number"
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Delivery Fee
              </label>
              <input
                type="number"
                step="0.01"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Booking Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional delivery instructions"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="space-y-1 border-t border-slate-200 pt-3 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <span>-{discountNum.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Delivery Fee</span>
              <span>+{deliveryFeeNum.toFixed(2)}</span>
            </div>
            <div className="flex justify-between pt-1 text-base font-extrabold text-slate-900">
              <span>Grand Total</span>
              <span>{grandTotal.toFixed(2)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-extrabold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting ? "Booking Order..." : "Confirm & Book Order"}
          </button>
        </form>
      </div>
    </div>
  );
}