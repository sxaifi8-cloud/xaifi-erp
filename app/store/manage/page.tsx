"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  FolderPlus,
  PackagePlus,
  Tag,
  ArrowLeft,
  CheckCircle2,
  Trash2,
  Power,
  Layers,
  PhoneCall,
} from "lucide-react";

interface CategoryRow {
  id: string;
  name: string;
  brand: string | null;
  is_active: boolean;
}

interface PromotionRow {
  id: string;
  title: string;
  description: string | null;
  min_order_amount: number;
  discount_amount: number;
  discount_percent: number;
  is_active: boolean;
}

interface ProductSummary {
  id: string;
  name: string;
  category: string;
  brand: string | null;
  unit: string;
  pack_size: string | null;
  case_qty: number | null;
  cost_price: number;
  sale_price: number;
  qty_on_hand: number;
}

export default function StoreManagePage() {
  const supabase = useMemo(() => createClient(), []);

  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [promotions, setPromotions] = useState<PromotionRow[]>([]);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // 0. Dynamic Storefront Helpline Settings
  const [helplineLabel, setHelplineLabel] = useState("Order & Support Helpline");
  const [helplineNumber, setHelplineNumber] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  // 1. Add Category Form State
  const [catName, setCatName] = useState("");
  const [catBrand, setCatBrand] = useState("");
  const [savingCat, setSavingCat] = useState(false);

  // 2. Add Product Inside Category + Custom Case/Pack Size State
  const [prodName, setProdName] = useState("");
  const [prodCategory, setProdCategory] = useState("");
  const [prodBrand, setProdBrand] = useState("");
  const [prodBarcode, setProdBarcode] = useState("");
  const [prodUnit, setProdUnit] = useState("pcs");
  const [prodPackSize, setProdPackSize] = useState("");
  const [prodCaseQty, setProdCaseQty] = useState("1");
  const [prodOpeningStock, setProdOpeningStock] = useState("0");
  const [prodCostPrice, setProdCostPrice] = useState("0");
  const [prodSalePrice, setProdSalePrice] = useState("0");
  const [savingProd, setSavingProd] = useState(false);

  // 3. Add Promotion Form State
  const [promoTitle, setPromoTitle] = useState("");
  const [promoDesc, setPromoDesc] = useState("");
  const [promoMinOrder, setPromoMinOrder] = useState("0");
  const [promoDiscountAmt, setPromoDiscountAmt] = useState("0");
  const [promoDiscountPct, setPromoDiscountPct] = useState("0");
  const [savingPromo, setSavingPromo] = useState(false);

  const loadManageData = useCallback(async () => {
    setLoading(true);
    const [catRes, promoRes, prodRes, settingsRes] = await Promise.all([
      supabase.from("categories").select("*").order("name", { ascending: true }),
      supabase
        .from("promotions")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("products")
        .select(
          "id, name, category, brand, unit, pack_size, case_qty, cost_price, sale_price, qty_on_hand"
        )
        .order("name", { ascending: true }),
      supabase
        .from("store_settings")
        .select("helpline_number, helpline_label")
        .eq("id", "default")
        .maybeSingle(),
    ]);

    const loadedCats = (catRes.data as CategoryRow[]) ?? [];
    setCategories(loadedCats);
    setPromotions((promoRes.data as PromotionRow[]) ?? []);
    setProducts((prodRes.data as ProductSummary[]) ?? []);

    if (!settingsRes.error && settingsRes.data) {
      setHelplineNumber(settingsRes.data.helpline_number ?? "");
      setHelplineLabel(
        settingsRes.data.helpline_label ?? "Order & Support Helpline"
      );
    }

    if (!prodCategory && loadedCats.length > 0) {
      setProdCategory(loadedCats[0].name);
    }
    setLoading(false);
  }, [supabase, prodCategory]);

  useEffect(() => {
    loadManageData();
  }, [loadManageData]);

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    const { error } = await supabase.from("store_settings").upsert({
      id: "default",
      helpline_label: helplineLabel.trim() || "Order & Support Helpline",
      helpline_number: helplineNumber.trim() || null,
      updated_at: new Date().toISOString(),
    });
    setSavingSettings(false);

    if (error) {
      alert(`Failed to save helpline settings: ${error.message}`);
      return;
    }

    setStatusBanner("Storefront helpline settings saved.");
    await loadManageData();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = catName.trim();
    if (!cleanName) return;

    setSavingCat(true);
    const { error } = await supabase.from("categories").insert({
      name: cleanName,
      brand: catBrand.trim() || null,
      is_active: true,
    });
    setSavingCat(false);

    if (error) {
      alert(`Failed to add category: ${error.message}`);
      return;
    }

    setCatName("");
    setCatBrand("");
    setProdCategory(cleanName);
    if (catBrand.trim()) setProdBrand(catBrand.trim());
    setStatusBanner(`Category "${cleanName}" added.`);
    await loadManageData();
  };

  const toggleCategoryActive = async (cat: CategoryRow) => {
    const { error } = await supabase
      .from("categories")
      .update({ is_active: !cat.is_active })
      .eq("id", cat.id);
    if (!error) {
      await loadManageData();
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenCategory = prodCategory.trim();
    if (!prodName.trim() || !chosenCategory) {
      alert("Please enter a product name and select or type a category.");
      return;
    }

    setSavingProd(true);
    const caseQtyNum = Math.max(1, Number(prodCaseQty) || 1);
    const openingQtyNum = Math.max(0, Number(prodOpeningStock) || 0);
    const costNum = Math.max(0, Number(prodCostPrice) || 0);
    const saleNum = Math.max(0, Number(prodSalePrice) || 0);

    const payload: Record<string, unknown> = {
      name: prodName.trim(),
      category: chosenCategory,
      brand: prodBrand.trim() || null,
      barcode: prodBarcode.trim() || null,
      unit: prodUnit.trim() || "pcs",
      pack_size: prodPackSize.trim() || null,
      case_qty: caseQtyNum,
      qty_on_hand: openingQtyNum,
      cost_price: costNum,
      sale_price: saleNum,
    };

    const { error } = await supabase.from("products").insert(payload);
    setSavingProd(false);

    if (error) {
      alert(`Failed to add product: ${error.message}`);
      return;
    }

    setProdName("");
    setProdBarcode("");
    setProdPackSize("");
    setProdCaseQty("1");
    setProdOpeningStock("0");
    setStatusBanner(
      `Product added to "${chosenCategory}" with case/pack size ${caseQtyNum}.`
    );
    await loadManageData();
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoTitle.trim()) return;

    setSavingPromo(true);
    const { error } = await supabase.from("promotions").insert({
      title: promoTitle.trim(),
      description: promoDesc.trim() || null,
      min_order_amount: Math.max(0, Number(promoMinOrder) || 0),
      discount_amount: Math.max(0, Number(promoDiscountAmt) || 0),
      discount_percent: Math.max(0, Number(promoDiscountPct) || 0),
      is_active: true,
    });
    setSavingPromo(false);

    if (error) {
      alert(`Failed to add promo: ${error.message}`);
      return;
    }

    setPromoTitle("");
    setPromoDesc("");
    setPromoMinOrder("0");
    setPromoDiscountAmt("0");
    setPromoDiscountPct("0");
    setStatusBanner(`Promotion "${promoTitle.trim()}" created.`);
    await loadManageData();
  };

  const togglePromoActive = async (promo: PromotionRow) => {
    const { error } = await supabase
      .from("promotions")
      .update({ is_active: !promo.is_active })
      .eq("id", promo.id);
    if (!error) {
      await loadManageData();
    }
  };

  const deletePromo = async (id: string) => {
    const { error } = await supabase.from("promotions").delete().eq("id", id);
    if (!error) {
      await loadManageData();
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Storefront & Catalog Setup
          </h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            Manage storefront helpline, create categories, add custom-sized products & promos
          </p>
        </div>
        <Link
          href="/store"
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Storefront
        </Link>
      </div>

      {statusBanner && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {statusBanner}
          </span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 0. Dynamic Storefront Helpline Settings */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <PhoneCall className="h-5 w-5 text-cyan-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Storefront Helpline & Support Settings
            </h2>
            <p className="text-xs text-slate-500">
              Leave phone blank to hide the helpline banner on the storefront
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSaveStoreSettings}
          className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Banner Label
            </label>
            <input
              type="text"
              value={helplineLabel}
              onChange={(e) => setHelplineLabel(e.target.value)}
              placeholder="Order & Support Helpline"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-cyan-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Helpline Number
            </label>
            <input
              type="text"
              value={helplineNumber}
              onChange={(e) => setHelplineNumber(e.target.value)}
              placeholder="Enter support / order phone"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs focus:border-cyan-600 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="rounded-xl bg-cyan-600 px-4 py-2 text-xs font-bold text-white hover:bg-cyan-700 disabled:opacity-50"
          >
            {savingSettings ? "Saving..." : "Save Helpline"}
          </button>
        </form>
      </div>

      {/* Grid: Add Category + Add Promo */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 1. Category Form & List */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <FolderPlus className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              Add Category
            </h2>
          </div>

          <form onSubmit={handleCreateCategory} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g. Fabric Cleaning, Cooking Oil"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Default Brand (Optional)
                </label>
                <input
                  type="text"
                  value={catBrand}
                  onChange={(e) => setCatBrand(e.target.value)}
                  placeholder="e.g. Surf Excel, Dalda"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingCat}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {savingCat ? "Saving Category..." : "Save Category"}
            </button>
          </form>

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Existing Categories ({categories.length})
            </p>
            <div className="max-h-44 space-y-1.5 overflow-y-auto">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900">{c.name}</span>
                    {c.brand && (
                      <span className="ml-2 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                        {c.brand}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCategoryActive(c)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                      c.is_active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {c.is_active ? "Active" : "Hidden"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 2. Promotion Form & List */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Tag className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-bold text-slate-900">
              Add Promotion / Offer
            </h2>
          </div>

          <form onSubmit={handleCreatePromo} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Promo Title *
                </label>
                <input
                  type="text"
                  required
                  value={promoTitle}
                  onChange={(e) => setPromoTitle(e.target.value)}
                  placeholder="e.g. Perfect Store Coupon"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Min Order Amount
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={promoMinOrder}
                  onChange={(e) => setPromoMinOrder(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Flat Discount Amount
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={promoDiscountAmt}
                  onChange={(e) => setPromoDiscountAmt(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Discount (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={promoDiscountPct}
                  onChange={(e) => setPromoDiscountPct(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Offer Details
              </label>
              <input
                type="text"
                value={promoDesc}
                onChange={(e) => setPromoDesc(e.target.value)}
                placeholder="e.g. Save 500 on orders above 5,000"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={savingPromo}
              className="w-full rounded-xl bg-amber-600 py-2.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {savingPromo ? "Saving Promo..." : "Save Promotion"}
            </button>
          </form>

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Promotions ({promotions.length})
            </p>
            <div className="max-h-44 space-y-1.5 overflow-y-auto">
              {promotions.map((pr) => (
                <div
                  key={pr.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900">
                      {pr.title}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Min: {Number(pr.min_order_amount).toFixed(0)} · Flat:{" "}
                      {Number(pr.discount_amount).toFixed(0)} ·{" "}
                      {Number(pr.discount_percent)}%
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => togglePromoActive(pr)}
                      title="Toggle Active"
                      className={`rounded-lg p-1.5 ${
                        pr.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePromo(pr.id)}
                      title="Delete Promo"
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Add Product Inside Category with Custom Case / Pack Size */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <PackagePlus className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Add Product to Category & Customize Item Size
            </h2>
            <p className="text-xs text-slate-500">
              Set custom case/pack size (e.g., 72 pieces per case, 24 per carton, 1000 ml/g)
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateProduct} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Category *
              </label>
              <select
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
              >
                <option value="">-- Select Category --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="e.g. Surf Excel 90g"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Brand (Optional)
              </label>
              <input
                type="text"
                value={prodBrand}
                onChange={(e) => setProdBrand(e.target.value)}
                placeholder="e.g. Surf Excel"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Barcode (Optional)
              </label>
              <input
                type="text"
                value={prodBarcode}
                onChange={(e) => setProdBarcode(e.target.value)}
                placeholder="e.g. 890123456789"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Base Unit
              </label>
              <select
                value={prodUnit}
                onChange={(e) => setProdUnit(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="pcs">pcs</option>
                <option value="g">g</option>
                <option value="kg">kg</option>
                <option value="ml">ml</option>
                <option value="litre">litre</option>
                <option value="pack">pack</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Custom Item Size
              </label>
              <input
                type="text"
                value={prodPackSize}
                onChange={(e) => setProdPackSize(e.target.value)}
                placeholder="e.g. 90g / 500ml"
                className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-blue-800">
                <Layers className="h-3.5 w-3.5 text-blue-600" />
                Units Per Case
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={prodCaseQty}
                onChange={(e) => setProdCaseQty(e.target.value)}
                placeholder="e.g. 72"
                className="mt-1 w-full rounded-xl border border-blue-300 bg-blue-50/40 px-2.5 py-2 text-xs font-bold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Opening Stock
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={prodOpeningStock}
                onChange={(e) => setProdOpeningStock(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Cost Price
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={prodCostPrice}
                onChange={(e) => setProdCostPrice(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Sale Price
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={prodSalePrice}
                onChange={(e) => setProdSalePrice(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProd}
            className="rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {savingProd ? "Adding Product..." : "Add Product to Category"}
          </button>
        </form>

        {/* Products Preview Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-bold text-slate-700">
              <tr>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Item Size</th>
                <th className="px-3 py-2 text-right">Case Qty</th>
                <th className="px-3 py-2 text-right">Stock</th>
                <th className="px-3 py-2 text-right">Sale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                    Loading products...
                  </td>
                </tr>
              ) : (
                products.slice(0, 15).map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-semibold text-slate-900">
                      {p.name}
                    </td>
                    <td className="px-3 py-2 text-slate-600">{p.category}</td>
                    <td className="px-3 py-2 text-slate-600">
                      {p.pack_size || `1 ${p.unit}`}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-blue-700">
                      {Number(p.case_qty || 1)} {p.unit}
                    </td>
                    <td className="px-3 py-2 text-right font-medium">
                      {Number(p.qty_on_hand)} {p.unit}
                    </td>
                    <td className="px-3 py-2 text-right font-bold">
                      {Number(p.sale_price).toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}