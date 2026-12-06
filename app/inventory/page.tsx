// FILE: inventory-page.tsx  ->  save as: app/inventory/page.tsx
"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  AlertTriangle,
  Clock,
  X,
  Package,
  ImagePlus,
} from "lucide-react";
import { uploadToCloudinary, validateImageFile } from "@/lib/cloudinary";

interface Product {
  id: string;
  sku: string | null;
  barcode: string | null;
  name: string;
  category: string;
  unit: string;
  cost_price: number;
  sale_price: number;
  qty_on_hand: number;
  min_stock_alert: number;
  expiry_date: string | null;
  image_url: string | null;
}

type FilterTab = "all" | "low_stock" | "near_expiry";

function ProductThumb({
  src,
  alt,
  size = "md",
}: {
  src?: string | null;
  alt: string;
  size?: "sm" | "md" | "lg";
}) {
  const [failed, setFailed] = useState(false);
  const dim =
    size === "sm" ? "h-8 w-8" : size === "lg" ? "h-16 w-16" : "h-12 w-12";

  if (!src || failed) {
    return (
      <div
        className={`${dim} flex shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-400`}
      >
        <Package className="h-5 w-5" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${dim} shrink-0 rounded-xl border border-slate-200 bg-white object-cover`}
    />
  );
}

export default function InventoryPage() {
  const supabase = useMemo(() => createClient(), []);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");

  // Edit modal state
  const [editing, setEditing] = useState<Product | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [newImageFile, setNewImageFile] = useState<File | null>(null);
  const [newImagePreview, setNewImagePreview] = useState<string | null>(null);

  const openEdit = (p: Product) => {
    setEditing({ ...p });
    setNewImageFile(null);
    setNewImagePreview(null);
  };

  const closeEdit = () => {
    if (newImagePreview) URL.revokeObjectURL(newImagePreview);
    setEditing(null);
    setNewImageFile(null);
    setNewImagePreview(null);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateImageFile(file);
    if (err) {
      alert(err);
      e.target.value = "";
      return;
    }
    if (newImagePreview) URL.revokeObjectURL(newImagePreview);
    setNewImageFile(file);
    setNewImagePreview(URL.createObjectURL(file));
  };

  const loadProducts = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });
    setProducts((data as Product[]) ?? []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const isLowStock = (p: Product) =>
    Number(p.qty_on_hand) <= Number(p.min_stock_alert);

  const isNearExpiry = (p: Product) => {
    if (!p.expiry_date) return false;
    const exp = new Date(p.expiry_date);
    const limit = new Date();
    limit.setDate(limit.getDate() + 30);
    return exp <= limit;
  };

  const lowStockCount = useMemo(
    () => products.filter(isLowStock).length,
    [products]
  );

  const nearExpiryCount = useMemo(
    () => products.filter(isNearExpiry).length,
    [products]
  );

  const visibleProducts = useMemo(() => {
    return products.filter((p) => {
      if (tab === "low_stock" && !isLowStock(p)) return false;
      if (tab === "near_expiry" && !isNearExpiry(p)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          (p.sku && p.sku.toLowerCase().includes(q)) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)) ||
          p.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, tab, search]);

  const handleDelete = async (product: Product) => {
    const confirmed = window.confirm(
      `Delete "${product.name}"? This cannot be undone.`
    );
    if (!confirmed) return;

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", product.id);
    if (error) {
      alert(`Could not delete product: ${error.message}`);
      return;
    }
    setProducts((prev) => prev.filter((item) => item.id !== product.id));
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);

    let imageUrl = editing.image_url;
    if (newImageFile) {
      try {
        imageUrl = await uploadToCloudinary(newImageFile);
      } catch (err) {
        setSavingEdit(false);
        alert(err instanceof Error ? err.message : "Image upload failed.");
        return;
      }
    }

    const { error } = await supabase
      .from("products")
      .update({
        image_url: imageUrl,
        name: editing.name.trim(),
        sku: editing.sku?.trim() || null,
        barcode: editing.barcode?.trim() || null,
        category: editing.category.trim() || "General",
        unit: editing.unit.trim() || "pcs",
        cost_price: Number(editing.cost_price) || 0,
        sale_price: Number(editing.sale_price) || 0,
        qty_on_hand: Number(editing.qty_on_hand) || 0,
        min_stock_alert: Number(editing.min_stock_alert) || 0,
        expiry_date: editing.expiry_date || null,
      })
      .eq("id", editing.id);

    setSavingEdit(false);

    if (error) {
      alert(`Update failed: ${error.message}`);
      return;
    }

    setProducts((prev) =>
      prev.map((item) =>
        item.id === editing.id ? { ...editing, image_url: imageUrl } : item
      )
    );
    closeEdit();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Inventory
          </h1>
          <p className="text-sm text-slate-500">
            Stock levels, low-stock alerts, near-expiry items, edit & delete
          </p>
        </div>
        <Link
          href="/inventory/add"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          Add Product
        </Link>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setTab("all")}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-medium sm:text-sm ${
              tab === "all"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            All ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("low_stock")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium sm:text-sm ${
              tab === "low_stock"
                ? "bg-amber-600 text-white"
                : "border border-slate-200 bg-white text-amber-700"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Low Stock ({lowStockCount})
          </button>
          <button
            type="button"
            onClick={() => setTab("near_expiry")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium sm:text-sm ${
              tab === "near_expiry"
                ? "bg-rose-600 text-white"
                : "border border-slate-200 bg-white text-rose-700"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Near Expiry ({nearExpiryCount})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, SKU, barcode..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
      </div>

      {/* Product Cards (Mobile-first & clean on desktop) */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading products...
        </div>
      ) : visibleProducts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No matching products found.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {visibleProducts.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <ProductThumb src={p.image_url} alt={p.name} />
                    <div className="min-w-0">
                      <h2 className="font-semibold text-slate-900">
                        {p.name}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {p.category} · {p.sku || "No SKU"}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
                    {Number(p.qty_on_hand)} {p.unit}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {isLowStock(p) && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200">
                      Low Stock (Alert: {p.min_stock_alert})
                    </span>
                  )}
                  {isNearExpiry(p) && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200">
                      Exp: {p.expiry_date}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <div className="text-xs text-slate-600">
                  Cost:{" "}
                  <span className="font-medium text-slate-800">
                    {Number(p.cost_price).toFixed(2)}
                  </span>{" "}
                  · Sale:{" "}
                  <span className="font-semibold text-emerald-700">
                    {Number(p.sale_price).toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                    aria-label={`Edit ${p.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(p)}
                    className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                    aria-label={`Delete ${p.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Product Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
          <form
            onSubmit={handleUpdate}
            className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <ProductThumb
                  src={newImagePreview ?? editing.image_url}
                  alt={editing.name}
                  size="lg"
                />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Edit Product
                  </h3>
                  <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <ImagePlus className="h-3.5 w-3.5" />
                    {editing.image_url || newImagePreview
                      ? "Change image"
                      : "Add image"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImagePick}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              <button
                type="button"
                onClick={closeEdit}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Name
              </label>
              <input
                type="text"
                required
                value={editing.name}
                onChange={(e) =>
                  setEditing({ ...editing, name: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Cost Price
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.cost_price}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      cost_price: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Sale Price
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.sale_price}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      sale_price: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Qty on Hand
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.qty_on_hand}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      qty_on_hand: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Low Stock Alert
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.min_stock_alert}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      min_stock_alert: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Expiry Date
              </label>
              <input
                type="date"
                value={editing.expiry_date ?? ""}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    expiry_date: e.target.value || null,
                  })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeEdit}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}