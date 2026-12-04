"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  Search,
  ShoppingCart,
  Tag,
  Sparkles,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  X,
  PhoneCall,
  Layers,
  User,
  Phone,
  ArrowRight,
  Percent,
  MapPin,
} from "lucide-react";

interface Product {
  id: string;
  sku: string | null;
  barcode: string | null;
  name: string;
  category: string;
  brand?: string | null;
  case_qty?: number | null;
  unit: string;
  pack_size: string | null;
  cost_price: number;
  sale_price: number;
  qty_on_hand: number;
}

interface CategoryItem {
  id: string;
  name: string;
  brand?: string | null;
  is_active?: boolean;
}

interface PromotionItem {
  id: string;
  title: string;
  description: string | null;
  min_order_amount: number;
  discount_amount: number;
  discount_percent: number;
  is_active: boolean;
}

interface Party {
  id: string;
  name: string;
  phone: string | null;
  current_balance: number;
}

interface StoreCartLine {
  lineKey: string;
  product: Product;
  mode: "case" | "piece";
  modeLabel: string;
  baseMultiplier: number;
  qty: number;
  unitCost: number;
  unitPrice: number;
}

interface StoreSettings {
  helpline_number: string | null;
  helpline_label: string | null;
}

const DEFAULT_PROMOS: PromotionItem[] = [
  {
    id: "promo-default-1",
    title: "Bulk Order Saver",
    description: "Save 150.00 on orders of 2,500.00 or more",
    min_order_amount: 2500,
    discount_amount: 150,
    discount_percent: 0,
    is_active: true,
  },
  {
    id: "promo-default-2",
    title: "Flash Stock Discount (5%)",
    description: "5% off orders of 5,000.00 or more",
    min_order_amount: 5000,
    discount_amount: 0,
    discount_percent: 5,
    is_active: true,
  },
];

function getCaseMultiplier(product: Product): number {
  if (product.case_qty && Number(product.case_qty) > 1) {
    return Number(product.case_qty);
  }
  if (product.pack_size) {
    const parsed = parseFloat(product.pack_size);
    if (!Number.isNaN(parsed) && parsed > 1) {
      return parsed;
    }
  }
  const u = (product.unit || "").toLowerCase();
  if (u === "g" || u === "ml") return 1000;
  return 1;
}

export default function StorefrontPage() {
  const supabase = useMemo(() => createClient(), []);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [promotions, setPromotions] = useState<PromotionItem[]>(DEFAULT_PROMOS);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>({
    helpline_number: null,
    helpline_label: "Order & Support Helpline",
  });
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<
    "home" | "categories" | "cart" | "offers"
  >("home");
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [selectedBrand, setSelectedBrand] = useState<string>("All");
  const [showPromoPopup, setShowPromoPopup] = useState<boolean>(true);
  const [activeOffersProdId, setActiveOffersProdId] = useState<string | null>(
    null
  );

  const [cart, setCart] = useState<StoreCartLine[]>([]);
  const [selectedPartyId, setSelectedPartyId] = useState<string>("");
  const [customerName, setCustomerName] = useState("Shopkeeper / Walk-in");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryZone, setDeliveryZone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [orderSource, setOrderSource] = useState<"storefront" | "order_booker">(
    "storefront"
  );
  const [orderSuccessNo, setOrderSuccessNo] = useState<string | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);

  const loadStoreData = useCallback(async () => {
    setLoading(true);
    const [prodRes, partyRes, catRes, promoRes, settingsRes] =
      await Promise.all([
        supabase.from("products").select("*").order("name", { ascending: true }),
        supabase
          .from("parties")
          .select("id, name, phone, current_balance")
          .eq("party_type", "customer")
          .order("name", { ascending: true }),
        supabase
          .from("categories")
          .select("*")
          .eq("is_active", true)
          .order("name", { ascending: true }),
        supabase.from("promotions").select("*").eq("is_active", true),
        supabase
          .from("store_settings")
          .select("helpline_number, helpline_label")
          .eq("id", "default")
          .maybeSingle(),
      ]);

    const loadedProds = (prodRes.data as Product[]) ?? [];
    setProducts(loadedProds);
    setCustomers((partyRes.data as Party[]) ?? []);

    if (!catRes.error && catRes.data && catRes.data.length > 0) {
      setCategories(catRes.data as CategoryItem[]);
    } else {
      const uniqueCats = Array.from(
        new Set(loadedProds.map((p) => p.category).filter(Boolean))
      ).map((name, i) => ({ id: `cat-${i}`, name, is_active: true }));
      setCategories(uniqueCats);
    }

    if (!promoRes.error && promoRes.data && promoRes.data.length > 0) {
      setPromotions(promoRes.data as PromotionItem[]);
    } else {
      setPromotions(DEFAULT_PROMOS);
    }

    if (!settingsRes.error && settingsRes.data) {
      setStoreSettings({
        helpline_number: settingsRes.data.helpline_number ?? null,
        helpline_label:
          settingsRes.data.helpline_label ?? "Order & Support Helpline",
      });
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadStoreData();
  }, [loadStoreData]);

  const brands = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.brand && p.brand.trim()) {
        set.add(p.brand.trim());
      } else if (p.category) {
        set.add(p.category.trim());
      }
    });
    return ["All", ...Array.from(set)];
  }, [products]);

  const categoryNames = useMemo(() => {
    const names = categories.map((c) => c.name);
    return ["All", ...Array.from(new Set(names))];
  }, [categories]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCat =
        selectedCategory === "All" || p.category === selectedCategory;
      const itemBrand = (p.brand || p.category || "").trim();
      const matchesBrand =
        selectedBrand === "All" || itemBrand === selectedBrand;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q));
      return matchesCat && matchesBrand && matchesQuery;
    });
  }, [products, selectedCategory, selectedBrand, search]);

  const addLineToStoreCart = (
    product: Product,
    mode: "case" | "piece",
    deltaQty: number
  ) => {
    const caseMult = getCaseMultiplier(product);
    const baseMult = mode === "case" ? caseMult : 1;
    const baseCost = Number(product.cost_price) || 0;
    const baseSale = Number(product.sale_price) || 0;

    const unitCost = Number((baseCost * baseMult).toFixed(2));
    const unitPrice = Number((baseSale * baseMult).toFixed(2));
    const modeLabel =
      mode === "case"
        ? `Case (${caseMult} ${product.unit})`
        : `Piece (${product.unit})`;

    const lineKey = `${product.id}::${mode}`;

    setCart((prev) => {
      const idx = prev.findIndex((item) => item.lineKey === lineKey);
      if (idx === -1) {
        if (deltaQty <= 0) return prev;
        const neededBase = deltaQty * baseMult;
        if (neededBase > Number(product.qty_on_hand)) {
          alert(
            `Only ${product.qty_on_hand} ${product.unit} available in stock.`
          );
          return prev;
        }
        return [
          ...prev,
          {
            lineKey,
            product,
            mode,
            modeLabel,
            baseMultiplier: baseMult,
            qty: deltaQty,
            unitCost,
            unitPrice,
          },
        ];
      }

      const nextQty = prev[idx].qty + deltaQty;
      if (nextQty <= 0) {
        return prev.filter((_, i) => i !== idx);
      }
      const neededBase = nextQty * prev[idx].baseMultiplier;
      if (neededBase > Number(product.qty_on_hand)) {
        alert(
          `Only ${product.qty_on_hand} ${product.unit} available in stock.`
        );
        return prev;
      }
      return prev.map((item, i) =>
        i === idx ? { ...item, qty: nextQty } : item
      );
    });
  };

  const getLineQty = (productId: string, mode: "case" | "piece"): number => {
    return (
      cart.find((c) => c.lineKey === `${productId}::${mode}`)?.qty ?? 0
    );
  };

  const rawSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty * item.unitPrice, 0),
    [cart]
  );

  const totalMargin = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + (item.unitPrice - item.unitCost) * item.qty,
        0
      ),
    [cart]
  );

  const appliedPromos = useMemo(() => {
    return promotions.filter(
      (pr) => pr.is_active && rawSubtotal >= Number(pr.min_order_amount || 0)
    );
  }, [promotions, rawSubtotal]);

  const promoSavings = useMemo(() => {
    return appliedPromos.reduce((sum, pr) => {
      const flat = Number(pr.discount_amount || 0);
      const pct =
        Number(pr.discount_percent || 0) > 0
          ? (rawSubtotal * Number(pr.discount_percent)) / 100
          : 0;
      return sum + flat + pct;
    }, 0);
  }, [appliedPromos, rawSubtotal]);

  const finalOrderAmount = Math.max(0, rawSubtotal - promoSavings);
  const totalCartUnits = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  );

  const handlePlaceOrder = async () => {
    if (cart.length === 0) {
      alert("Add items to your cart first.");
      return;
    }
    setPlacingOrder(true);

    const invoiceNo = `ORD-${Date.now().toString().slice(-6)}`;
    const { data: saleRow, error: saleErr } = await supabase
      .from("sales")
      .insert({
        invoice_no: invoiceNo,
        customer_id: selectedPartyId || null,
        customer_name: customerName.trim() || "Shopkeeper / Walk-in",
        customer_phone: customerPhone.trim() || null,
        operator_name:
          orderSource === "order_booker" ? "Order Booker" : "Storefront Order",
        order_source: orderSource,
        delivery_zone: deliveryZone.trim() || null,
        delivery_address: deliveryAddress.trim() || null,
        transaction_type: "sale",
        subtotal: rawSubtotal,
        discount: Number(promoSavings.toFixed(2)),
        total: Number(finalOrderAmount.toFixed(2)),
        paid_amount: 0,
        payment_method: "credit",
        delivery_status: "pending",
        notes:
          appliedPromos.length > 0
            ? `Promos applied: ${appliedPromos.map((p) => p.title).join(", ")}`
            : `${orderSource === "order_booker" ? "Order Booking" : "Storefront"} Order`,
      })
      .select()
      .single();

    if (saleErr || !saleRow) {
      setPlacingOrder(false);
      alert(`Could not place order: ${saleErr?.message || "Unknown error"}`);
      return;
    }

    const lineItemsPayload = cart.map((item) => {
      const totalBaseQty = item.qty * item.baseMultiplier;
      const lineTotal = item.qty * item.unitPrice;
      return {
        sale_id: saleRow.id,
        product_id: item.product.id,
        qty: totalBaseQty,
        unit_cost:
          totalBaseQty > 0 ? (item.qty * item.unitCost) / totalBaseQty : 0,
        unit_price: totalBaseQty > 0 ? lineTotal / totalBaseQty : 0,
        line_total: lineTotal,
      };
    });

    const { error: itemsErr } = await supabase
      .from("sale_items")
      .insert(lineItemsPayload);

    setPlacingOrder(false);

    if (itemsErr) {
      alert(`Order saved with item warning: ${itemsErr.message}`);
      return;
    }

    setOrderSuccessNo(invoiceNo);
    setCart([]);
    setActiveTab("home");
    await loadStoreData();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-24">
      {/* Top Blue Storefront Header + Search */}
      <div className="overflow-hidden rounded-2xl bg-blue-600 text-white shadow-sm">
        <div className="flex items-center gap-2 p-3">
          <button
            type="button"
            onClick={() => setActiveTab("home")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-800 font-extrabold tracking-tight text-white"
            title="Store Home"
          >
            XE
          </button>

          <div className="relative flex-1">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="What do you need today?"
              className="w-full rounded-xl bg-white py-2 pr-3 pl-9 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none sm:text-sm"
            />
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("cart")}
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white hover:bg-blue-800"
            aria-label="Open Cart"
          >
            <ShoppingCart className="h-5 w-5" />
            {totalCartUnits > 0 && (
              <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold text-slate-950">
                {totalCartUnits}
              </span>
            )}
          </button>
        </div>

        {/* Hero Offer Banner */}
        <div className="flex items-center justify-between bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-600 px-4 py-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-300/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
              <Sparkles className="h-3 w-3" />
              Retailer Offers & Schemes
            </span>
            <h1 className="text-lg font-extrabold leading-tight sm:text-xl">
              View available offers
            </h1>
            <button
              type="button"
              onClick={() => setActiveTab("offers")}
              className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 hover:underline"
            >
              <span>Explore offers</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-xs">
            <Tag className="h-7 w-7 text-amber-300" />
          </div>
        </div>
      </div>

      {/* Order Confirmation Banner */}
      {orderSuccessNo && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-950">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="font-bold">Order Confirmed ({orderSuccessNo})</p>
              <p className="text-[11px] text-emerald-800">
                Queued for dispatch in Sales & Delivery pipeline.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOrderSuccessNo(null)}
            className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Quick Action Pills: Orders, Flash Sale, All Items */}
      <div className="grid grid-cols-3 gap-2">
        <Link
          href="/sales"
          className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-2xs hover:bg-slate-50"
        >
          <Layers className="h-3.5 w-3.5 text-blue-600" />
          <span>Orders & Delivery</span>
        </Link>
        <button
          type="button"
          onClick={() => setActiveTab("offers")}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 shadow-2xs hover:bg-amber-100"
        >
          <Percent className="h-3.5 w-3.5 text-amber-600" />
          <span>Flash Sale</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setSelectedCategory("All");
            setSelectedBrand("All");
            setActiveTab("home");
          }}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-900 shadow-2xs hover:bg-indigo-100"
        >
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
          <span>All Items</span>
        </button>
      </div>

      {/* Dynamic Helpline Strip (Only shown when configured in store_settings) */}
      {storeSettings.helpline_number && (
        <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2.5 text-white shadow-2xs">
          <div className="flex items-center gap-2">
            <PhoneCall className="h-4 w-4 text-amber-300" />
            <span className="text-[11px] font-extrabold uppercase tracking-wide">
              {storeSettings.helpline_label || "Order & Support Helpline"}
            </span>
          </div>
          <span className="font-mono text-xs font-extrabold sm:text-sm">
            {storeSettings.helpline_number}
          </span>
        </div>
      )}

      {/* TAB: OFFERS & PROMOS */}
      {activeTab === "offers" && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h2 className="text-sm font-extrabold text-slate-900">
              Active Retailer Offers & Promos
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className="text-xs font-bold text-blue-600 hover:underline"
            >
              Back to Catalog
            </button>
          </div>
          <div className="space-y-2.5">
            {promotions.map((pr) => {
              const unlocked = rawSubtotal >= Number(pr.min_order_amount || 0);
              return (
                <div
                  key={pr.id}
                  className={`rounded-xl border p-3.5 ${
                    unlocked
                      ? "border-emerald-300 bg-emerald-50/70"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-slate-900">
                      {pr.title}
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        unlocked
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {unlocked
                        ? "Applied in Cart"
                        : `Min ${Number(pr.min_order_amount).toFixed(0)}`}
                    </span>
                  </div>
                  {pr.description && (
                    <p className="mt-1 text-xs text-slate-600">
                      {pr.description}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: CART SCREEN */}
      {activeTab === "cart" && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Order Cart ({totalCartUnits} unit
                {totalCartUnits === 1 ? "" : "s"})
              </h2>
              <p className="text-[11px] text-slate-500">
                Shopkeeper Margin: <strong>+{totalMargin.toFixed(2)}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
            >
              + Add More Items
            </button>
          </div>

          {appliedPromos.length > 0 && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <Percent className="h-4 w-4 text-emerald-700" />
                <div>
                  <p className="font-bold text-emerald-950">
                    {appliedPromos.length} Promo
                    {appliedPromos.length > 1 ? "s" : ""} Applied!
                  </p>
                  <p className="text-[11px] text-emerald-800">
                    Promo savings: <strong>{promoSavings.toFixed(2)}</strong>
                  </p>
                </div>
              </div>
              <span className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white">
                -{promoSavings.toFixed(2)}
              </span>
            </div>
          )}

          {/* Order Source & Customer / Delivery Details */}
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase text-slate-500">
                Order Channel
              </span>
              <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setOrderSource("storefront")}
                  className={`rounded-md px-2.5 py-1 ${
                    orderSource === "storefront"
                      ? "bg-blue-600 text-white"
                      : "text-slate-600"
                  }`}
                >
                  Direct Storefront
                </button>
                <button
                  type="button"
                  onClick={() => setOrderSource("order_booker")}
                  className={`rounded-md px-2.5 py-1 ${
                    orderSource === "order_booker"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600"
                  }`}
                >
                  Order Booker
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500">
                  Saved Party
                </label>
                <select
                  value={selectedPartyId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedPartyId(id);
                    const found = customers.find((c) => c.id === id);
                    if (found) {
                      setCustomerName(found.name);
                      setCustomerPhone(found.phone ?? "");
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">-- Walk-in Shop --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <User className="h-3 w-3" /> Shop / Customer Name
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <Phone className="h-3 w-3" /> Phone Number
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Contact phone"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <MapPin className="h-3 w-3" /> Delivery Zone / Area
                </label>
                <input
                  type="text"
                  value={deliveryZone}
                  onChange={(e) => setDeliveryZone(e.target.value)}
                  placeholder="e.g. D Ground, Kohinoor, Madina Town"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500">
                  Delivery Address
                </label>
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Street / shop / landmark"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>

          {cart.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Your order cart is empty. Browse products to add Cases or Pieces.
            </div>
          ) : (
            <div className="space-y-2.5">
              {cart.map((item) => {
                const lineGross = item.qty * item.unitPrice;
                const lineMargin = (item.unitPrice - item.unitCost) * item.qty;

                return (
                  <div
                    key={item.lineKey}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {item.product.name}
                      </p>
                      <p className="text-[11px] font-medium text-blue-700">
                        {item.modeLabel} · Deducts{" "}
                        {item.qty * item.baseMultiplier} {item.product.unit}
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        Shopkeeper margin: +{lineMargin.toFixed(2)}
                      </p>
                      <p className="mt-1 text-sm font-extrabold text-slate-900">
                        {lineGross.toFixed(2)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          addLineToStoreCart(item.product, item.mode, -1)
                        }
                        className="rounded-lg border border-slate-300 bg-slate-50 p-1.5 text-slate-700 hover:bg-slate-200"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-extrabold">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          addLineToStoreCart(item.product, item.mode, 1)
                        }
                        className="rounded-lg border border-slate-300 bg-slate-50 p-1.5 text-slate-700 hover:bg-slate-200"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          addLineToStoreCart(item.product, item.mode, -item.qty)
                        }
                        className="ml-1 rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {cart.length > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-blue-600 p-4 text-white">
              <div>
                <p className="text-[11px] text-blue-100">
                  Subtotal: {rawSubtotal.toFixed(2)}
                  {promoSavings > 0
                    ? ` · Saved ${promoSavings.toFixed(2)}`
                    : ""}
                </p>
                <p className="text-lg font-extrabold">
                  Final Amount: {finalOrderAmount.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                disabled={placingOrder}
                onClick={handlePlaceOrder}
                className="rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-blue-700 shadow-xs hover:bg-blue-50 disabled:opacity-50"
              >
                {placingOrder ? "Confirming..." : "Confirm Order"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB: HOME & CATEGORIES */}
      {(activeTab === "home" || activeTab === "categories") && (
        <>
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">Brands</h2>
              {selectedBrand !== "All" && (
                <button
                  type="button"
                  onClick={() => setSelectedBrand("All")}
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  Reset ({selectedBrand})
                </button>
              )}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {brands.map((brand) => {
                const active = selectedBrand === brand;
                return (
                  <button
                    key={brand}
                    type="button"
                    onClick={() => setSelectedBrand(brand)}
                    className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                      active
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                    }`}
                  >
                    {brand}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">
                Categories
              </h2>
              {selectedCategory !== "All" && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory("All")}
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  Show All
                </button>
              )}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {categoryNames.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`shrink-0 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                      active
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">
                {selectedCategory === "All"
                  ? "Catalog Products"
                  : selectedCategory}{" "}
                ({filteredProducts.length})
              </h2>
              <div className="flex items-center gap-3">
                <Link
                  href="/store/manage"
                  className="text-xs font-bold text-indigo-600 hover:underline"
                >
                  Manage Promos & Categories
                </Link>
                <Link
                  href="/inventory/add"
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  + Add Product
                </Link>
              </div>
            </div>

            {loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                Loading storefront catalog...
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                No matching products found.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredProducts.map((p) => {
                  const caseMult = getCaseMultiplier(p);
                  const baseCost = Number(p.cost_price) || 0;
                  const baseSale = Number(p.sale_price) || 0;
                  const unitMargin = baseSale - baseCost;
                  const caseSalePrice = Number((baseSale * caseMult).toFixed(2));
                  const caseQtyInCart = getLineQty(p.id, "case");
                  const pieceQtyInCart = getLineQty(p.id, "piece");

                  return (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            {p.category} · Stock: {Number(p.qty_on_hand)}{" "}
                            {p.unit}
                          </span>
                          <h3 className="mt-1 text-sm font-extrabold text-slate-900">
                            {p.name}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Unit price:{" "}
                            <strong className="text-slate-900">
                              {baseSale.toFixed(2)}
                            </strong>{" "}
                            / {p.unit}
                          </p>
                          <p className="text-[11px] font-semibold text-emerald-700">
                            Margin: +{unitMargin.toFixed(2)} per {p.unit}
                          </p>
                        </div>

                        <div className="text-right">
                          <span className="block text-[10px] font-semibold uppercase text-slate-400">
                            Case ({caseMult} {p.unit})
                          </span>
                          <span className="text-sm font-extrabold text-blue-700">
                            {caseSalePrice.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3.5 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
                          <div className="flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => addLineToStoreCart(p, "case", -1)}
                              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="text-xs font-extrabold text-slate-900">
                              {caseQtyInCart}
                            </span>
                            <button
                              type="button"
                              onClick={() => addLineToStoreCart(p, "case", 1)}
                              className="rounded-lg bg-blue-600 p-1.5 text-white hover:bg-blue-700"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="mt-1 text-center text-[10px] font-semibold text-slate-600">
                            Cases (1×{caseMult} {p.unit})
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
                          <div className="flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => addLineToStoreCart(p, "piece", -1)}
                              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="text-xs font-extrabold text-slate-900">
                              {pieceQtyInCart}
                            </span>
                            <button
                              type="button"
                              onClick={() => addLineToStoreCart(p, "piece", 1)}
                              className="rounded-lg bg-indigo-600 p-1.5 text-white hover:bg-indigo-700"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="mt-1 text-center text-[10px] font-semibold text-slate-600">
                            Piece ({p.unit})
                          </p>
                        </div>
                      </div>

                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveOffersProdId(
                              activeOffersProdId === p.id ? null : p.id
                            )
                          }
                          className="text-[11px] font-bold text-emerald-700 hover:underline"
                        >
                          {activeOffersProdId === p.id
                            ? "Hide offers ↑"
                            : "View offers >"}
                        </button>
                      </div>

                      {activeOffersProdId === p.id && (
                        <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-[11px] text-emerald-950">
                          {promotions.map((pr) => (
                            <p key={pr.id}>
                              • <strong>{pr.title}:</strong>{" "}
                              {pr.description ||
                                `Min order ${Number(pr.min_order_amount).toFixed(0)}`}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {showPromoPopup && promotions.length > 0 && activeTab === "home" && (
        <div className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-md rounded-2xl border border-blue-400 bg-gradient-to-r from-blue-700 to-indigo-700 p-4 text-white shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="inline-block rounded-md bg-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                PROMO UNLOCKED
              </span>
              <h3 className="mt-1 text-sm font-extrabold">
                {promotions[0].title}
              </h3>
              <p className="text-xs text-blue-100">
                {promotions[0].description ||
                  `Order ${Number(promotions[0].min_order_amount).toFixed(0)}+ to save`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPromoPopup(false)}
              className="rounded-lg bg-white/15 p-1 text-white hover:bg-white/25"
              aria-label="Close promo popup"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white shadow-lg">
        <div className="mx-auto grid max-w-2xl grid-cols-4">
          <button
            type="button"
            onClick={() => setActiveTab("home")}
            className={`flex flex-col items-center py-2.5 text-[11px] font-bold ${
              activeTab === "home" ? "text-blue-600" : "text-slate-500"
            }`}
          >
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("categories")}
            className={`flex flex-col items-center py-2.5 text-[11px] font-bold ${
              activeTab === "categories" ? "text-blue-600" : "text-slate-500"
            }`}
          >
            <span>Categories</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("cart")}
            className={`relative flex flex-col items-center py-2.5 text-[11px] font-bold ${
              activeTab === "cart" ? "text-blue-600" : "text-slate-500"
            }`}
          >
            <span>Cart ({totalCartUnits})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("offers")}
            className={`flex flex-col items-center py-2.5 text-[11px] font-bold ${
              activeTab === "offers" ? "text-blue-600" : "text-slate-500"
            }`}
          >
            <span>Offers</span>
          </button>
        </div>
      </div>
    </div>
  );
}