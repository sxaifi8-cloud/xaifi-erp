"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ImagePlus, Trash2, Power, Images } from "lucide-react";

interface BannerRow {
  id: string;
  placement: "hero" | "promo";
  section_title: string | null;
  title: string | null;
  image_url: string;
  link_url: string | null;
  sort_order: number;
  is_active: boolean;
}

interface BrandRow {
  id: string;
  name: string;
  logo_url: string | null;
}

interface CategoryRow {
  id: string;
  name: string;
  image_url: string | null;
}

const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

// Resize + compress in the browser so uploads stay small
async function resizeImage(file: File, maxSize: number): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    return await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.85)
    );
  } catch {
    return file;
  }
}

async function uploadToCloudinary(
  file: File,
  tag: string,
  maxSize: number
): Promise<string> {
  if (!CLOUD_NAME || !UPLOAD_PRESET) {
    throw new Error(
      "Cloudinary env variables missing. Check .env.local and restart the server."
    );
  }
  const blob = await resizeImage(file, maxSize);
  const form = new FormData();
  form.append("file", blob, "image.jpg");
  form.append("upload_preset", UPLOAD_PRESET);
  form.append("tags", tag);
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
    { method: "POST", body: form }
  );
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message || "Cloudinary upload failed");
  }
  return json.secure_url as string;
}

function checkImageFile(file: File | undefined): file is File {
  if (!file) return false;
  if (!file.type.startsWith("image/")) {
    alert("Please choose an image file.");
    return false;
  }
  if (file.size > 10 * 1024 * 1024) {
    alert("Image is too large (max 10 MB).");
    return false;
  }
  return true;
}

function Thumb({
  url,
  round,
  size = "h-12 w-12",
}: {
  url: string | null;
  round?: boolean;
  size?: string;
}) {
  return (
    <div
      className={`flex ${size} shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-slate-100 text-[9px] font-semibold text-slate-400 ${
        round ? "rounded-full" : "rounded-lg"
      }`}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        "None"
      )}
    </div>
  );
}

type LinkMode = "none" | "all" | "brand" | "category" | "custom";

function parseLink(value: string): { mode: LinkMode; name: string } {
  if (!value) return { mode: "none", name: "" };
  if (value === "/store") return { mode: "all", name: "" };
  const b = value.match(/^\/brand\/(.+)$/);
  if (b) {
    let n = b[1];
    try {
      n = decodeURIComponent(n);
    } catch {
      /* keep raw */
    }
    return { mode: "brand", name: n };
  }
  const c = value.match(/^\/category\/(.+)$/);
  if (c) {
    let n = c[1];
    try {
      n = decodeURIComponent(n);
    } catch {
      /* keep raw */
    }
    return { mode: "category", name: n };
  }
  return { mode: "custom", name: "" };
}

// Pick where a banner opens, so nobody has to type (and mistype) a path
function LinkPicker({
  value,
  onChange,
  brandNames,
  categoryNames,
}: {
  value: string;
  onChange: (v: string) => void;
  brandNames: string[];
  categoryNames: string[];
}) {
  const [mode, setMode] = useState<LinkMode>(parseLink(value).mode);
  const parsed = parseLink(value);

  const changeMode = (m: LinkMode) => {
    setMode(m);
    if (m === "none") onChange("");
    else if (m === "all") onChange("/store");
    else if (m === "brand")
      onChange(
        brandNames[0] ? `/brand/${encodeURIComponent(brandNames[0])}` : ""
      );
    else if (m === "category")
      onChange(
        categoryNames[0]
          ? `/category/${encodeURIComponent(categoryNames[0])}`
          : ""
      );
    else onChange("");
  };

  return (
    <div className="space-y-1.5">
      <select
        value={mode}
        onChange={(e) => changeMode(e.target.value as LinkMode)}
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
      >
        <option value="none">Nothing (just a picture)</option>
        <option value="all">All products</option>
        <option value="brand">A brand page</option>
        <option value="category">A category page</option>
        <option value="custom">Other link (advanced)</option>
      </select>

      {mode === "brand" && (
        <select
          value={parsed.mode === "brand" ? parsed.name : ""}
          onChange={(e) =>
            onChange(`/brand/${encodeURIComponent(e.target.value)}`)
          }
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        >
          {brandNames.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      )}

      {mode === "category" && (
        <select
          value={parsed.mode === "category" ? parsed.name : ""}
          onChange={(e) =>
            onChange(`/category/${encodeURIComponent(e.target.value)}`)
          }
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        >
          {categoryNames.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      )}

      {mode === "custom" && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://example.com or /store"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
        />
      )}
    </div>
  );
}

export default function StoreMediaManager() {
  const supabase = useMemo(() => createClient(), []);

  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [brandRows, setBrandRows] = useState<BrandRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [productBrandNames, setProductBrandNames] = useState<string[]>([]);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // New banner form
  const [bPlacement, setBPlacement] = useState<"hero" | "promo">("hero");
  const [bSection, setBSection] = useState("");
  const [bTitle, setBTitle] = useState("");
  const [bLink, setBLink] = useState("");
  const [bOrder, setBOrder] = useState("0");
  const [bFile, setBFile] = useState<File | null>(null);
  const [bPreview, setBPreview] = useState<string | null>(null);
  const [bInputKey, setBInputKey] = useState(0);
  const [savingBanner, setSavingBanner] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLink, setEditLink] = useState("");

  const load = useCallback(async () => {
    const [bannerRes, brandRes, catRes, prodRes] = await Promise.all([
      supabase
        .from("store_banners")
        .select("*")
        .order("placement", { ascending: true })
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false }),
      supabase.from("brands").select("id, name, logo_url"),
      supabase
        .from("categories")
        .select("id, name, image_url")
        .order("name", { ascending: true }),
      supabase.from("products").select("brand, category"),
    ]);

    if (bannerRes.error || brandRes.error || catRes.error) {
      setSetupError(
        bannerRes.error?.message ||
          brandRes.error?.message ||
          catRes.error?.message ||
          "Database setup missing."
      );
    } else {
      setSetupError(null);
    }

    setBanners(bannerRes.error ? [] : ((bannerRes.data as BannerRow[]) ?? []));
    setBrandRows(brandRes.error ? [] : ((brandRes.data as BrandRow[]) ?? []));
    setCategories(catRes.error ? [] : ((catRes.data as CategoryRow[]) ?? []));

    const names = new Set<string>();
    (
      (prodRes.data as { brand: string | null; category: string | null }[]) ??
      []
    ).forEach((p) => {
      const n = ((p.brand && p.brand.trim()) || p.category || "").trim();
      if (n) names.add(n);
    });
    setProductBrandNames(Array.from(names));
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  const brandList = useMemo(() => {
    const logoByName = new Map(brandRows.map((b) => [b.name, b.logo_url]));
    const all = new Set<string>([
      ...productBrandNames,
      ...brandRows.map((b) => b.name),
    ]);
    return Array.from(all)
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({ name, logo_url: logoByName.get(name) ?? null }));
  }, [productBrandNames, brandRows]);

  // ---------- Banners ----------
  const pickBannerFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setBFile(null);
      setBPreview(null);
      return;
    }
    if (!checkImageFile(file)) return;
    setBFile(file);
    setBPreview(URL.createObjectURL(file));
  };

  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bFile) {
      alert("Please choose a banner image.");
      return;
    }
    setSavingBanner(true);
    try {
      const url = await uploadToCloudinary(bFile, "store-banner", 1400);
      const { error } = await supabase.from("store_banners").insert({
        placement: bPlacement,
        section_title:
          bPlacement === "promo" ? bSection.trim() || "Promotions" : null,
        title: bTitle.trim() || null,
        image_url: url,
        link_url: bLink.trim() || null,
        sort_order: Math.round(Number(bOrder) || 0),
        is_active: true,
      });
      if (error) throw new Error(error.message);
      setBTitle("");
      setBLink("");
      setBFile(null);
      setBPreview(null);
      setBInputKey((k) => k + 1);
      setMessage("Banner added to the storefront.");
      await load();
    } catch (err) {
      alert(
        `Could not add banner: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    }
    setSavingBanner(false);
  };

  const toggleBanner = async (b: BannerRow) => {
    const { error } = await supabase
      .from("store_banners")
      .update({ is_active: !b.is_active })
      .eq("id", b.id);
    if (error) {
      alert(`Could not update banner: ${error.message}`);
      return;
    }
    setBanners((prev) =>
      prev.map((x) => (x.id === b.id ? { ...x, is_active: !b.is_active } : x))
    );
  };

  const deleteBanner = async (b: BannerRow) => {
    if (!confirm("Delete this banner?")) return;
    const { error } = await supabase
      .from("store_banners")
      .delete()
      .eq("id", b.id);
    if (error) {
      alert(`Could not delete banner: ${error.message}`);
      return;
    }
    setBanners((prev) => prev.filter((x) => x.id !== b.id));
    setMessage("Banner deleted.");
  };

  const saveBannerLink = async (b: BannerRow) => {
    const link = editLink.trim() || null;
    const { error } = await supabase
      .from("store_banners")
      .update({ link_url: link })
      .eq("id", b.id);
    if (error) {
      alert(`Could not save link: ${error.message}`);
      return;
    }
    setBanners((prev) =>
      prev.map((x) => (x.id === b.id ? { ...x, link_url: link } : x))
    );
    setEditingId(null);
    setMessage("Banner link updated.");
  };

  // ---------- Brand logos ----------
  const uploadBrandLogo = async (
    name: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!checkImageFile(file)) return;
    setBusyKey(`brand:${name}`);
    try {
      const url = await uploadToCloudinary(file, "brand-logo", 400);
      const { error } = await supabase
        .from("brands")
        .upsert({ name, logo_url: url }, { onConflict: "name" });
      if (error) throw new Error(error.message);
      setMessage(`Logo saved for "${name}".`);
      await load();
    } catch (err) {
      alert(
        `Logo upload failed: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    }
    setBusyKey(null);
  };

  const removeBrandLogo = async (name: string) => {
    if (!confirm(`Remove logo for "${name}"?`)) return;
    const { error } = await supabase
      .from("brands")
      .update({ logo_url: null })
      .eq("name", name);
    if (error) {
      alert(`Could not remove logo: ${error.message}`);
      return;
    }
    setMessage(`Logo removed for "${name}".`);
    await load();
  };

  // ---------- Category images ----------
  const uploadCategoryImage = async (
    cat: CategoryRow,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!checkImageFile(file)) return;
    setBusyKey(`cat:${cat.id}`);
    try {
      const url = await uploadToCloudinary(file, "category-image", 400);
      const { error } = await supabase
        .from("categories")
        .update({ image_url: url })
        .eq("id", cat.id);
      if (error) throw new Error(error.message);
      setCategories((prev) =>
        prev.map((c) => (c.id === cat.id ? { ...c, image_url: url } : c))
      );
      setMessage(`Image saved for "${cat.name}".`);
    } catch (err) {
      alert(
        `Image upload failed: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    }
    setBusyKey(null);
  };

  const removeCategoryImage = async (cat: CategoryRow) => {
    if (!confirm(`Remove image for "${cat.name}"?`)) return;
    const { error } = await supabase
      .from("categories")
      .update({ image_url: null })
      .eq("id", cat.id);
    if (error) {
      alert(`Could not remove image: ${error.message}`);
      return;
    }
    setCategories((prev) =>
      prev.map((c) => (c.id === cat.id ? { ...c, image_url: null } : c))
    );
  };

  return (
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <Images className="h-5 w-5 text-orange-600" />
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Storefront Banners, Brand Logos & Category Images
          </h2>
          <p className="text-xs text-slate-500">
            Upload the pictures customers see on the home page
          </p>
        </div>
      </div>

      {setupError && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <p className="font-bold">One-time database setup needed</p>
          <p className="mt-1">
            Open Supabase, go to SQL Editor, paste the contents of{" "}
            <code className="font-mono">store_media_setup.sql</code> and run it.
            Then refresh this page.
          </p>
          <p className="mt-1 font-mono text-[10px] text-amber-700">
            {setupError}
          </p>
        </div>
      )}

      {message && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
          <span>{message}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ---------- Banners ---------- */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Banners</h3>
          <p className="text-[11px] text-slate-500">
            <strong>Top slider</strong>: wide images at the top of the home
            page (best size 1200×500). <strong>Promo section</strong>: banners
            grouped under a heading with a "View all" link (best size
            1200×600).
          </p>
        </div>

        <form onSubmit={handleCreateBanner} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Where to show
              </label>
              <select
                value={bPlacement}
                onChange={(e) =>
                  setBPlacement(e.target.value as "hero" | "promo")
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="hero">Top slider</option>
                <option value="promo">Promo section</option>
              </select>
            </div>
            {bPlacement === "promo" && (
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Section heading
                </label>
                <input
                  type="text"
                  value={bSection}
                  onChange={(e) => setBSection(e.target.value)}
                  placeholder="e.g. Eid Offers"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Name (optional)
              </label>
              <input
                type="text"
                value={bTitle}
                onChange={(e) => setBTitle(e.target.value)}
                placeholder="For your reference"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Opens when tapped
              </label>
              <div className="mt-1">
                <LinkPicker
                  value={bLink}
                  onChange={setBLink}
                  brandNames={brandList.map((b) => b.name)}
                  categoryNames={categories.map((c) => c.name)}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Order (1 shows first)
              </label>
              <input
                type="number"
                value={bOrder}
                onChange={(e) => setBOrder(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
            <div className="flex h-20 w-40 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white text-[10px] font-semibold text-slate-400">
              {bPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={bPreview}
                  alt="Preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                "No image"
              )}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-900">
              <ImagePlus className="h-3.5 w-3.5" />
              {bFile ? "Change Image" : "Choose Image"}
              <input
                key={bInputKey}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={pickBannerFile}
              />
            </label>
            <button
              type="submit"
              disabled={savingBanner || !bFile}
              className="rounded-xl bg-orange-600 px-5 py-2 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              {savingBanner ? "Uploading..." : "Add Banner"}
            </button>
          </div>
        </form>

        <div className="max-h-96 space-y-2 overflow-y-auto">
          {banners.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">
              No banners yet. The storefront shows its default offer banner.
            </p>
          ) : (
            banners.map((b) => (
              <div
                key={b.id}
                className={`flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs ${
                  b.is_active ? "" : "opacity-60"
                }`}
              >
                <div className="h-14 w-28 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={b.image_url}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-900">
                    {b.placement === "hero"
                      ? "Top slider"
                      : `Promo: ${b.section_title || "Promotions"}`}
                    <span className="ml-2 font-medium text-slate-500">
                      order {b.sort_order}
                    </span>
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {b.title || "No name"}
                    {b.link_url ? ` · opens ${b.link_url}` : " · no link"}
                  </p>
                  {editingId === b.id && (
                    <div className="mt-2 space-y-2">
                      <LinkPicker
                        value={editLink}
                        onChange={setEditLink}
                        brandNames={brandList.map((x) => x.name)}
                        categoryNames={categories.map((c) => c.name)}
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => saveBannerLink(b)}
                          className="rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                        >
                          Save link
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg px-3 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-200"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(b.id);
                      setEditLink(b.link_url || "");
                    }}
                    title="Change where this banner opens"
                    className="rounded-lg bg-blue-50 px-2 py-1.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100"
                  >
                    Link
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleBanner(b)}
                    title={b.is_active ? "Hide banner" : "Show banner"}
                    className={`rounded-lg p-1.5 ${
                      b.is_active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteBanner(b)}
                    title="Delete banner"
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ---------- Brand logos ---------- */}
      <div className="space-y-2 border-t border-slate-100 pt-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Brand Logos ({brandList.length})
          </h3>
          <p className="text-[11px] text-slate-500">
            Shown in the round Brands row. Without a logo, the first product
            photo is used.
          </p>
        </div>
        <div className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
          {brandList.map((b) => {
            const busy = busyKey === `brand:${b.name}`;
            return (
              <div
                key={b.name}
                className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 p-2.5"
              >
                <Thumb url={b.logo_url} round size="h-12 w-12" />
                <p className="min-w-0 flex-1 truncate text-xs font-bold text-slate-900">
                  {b.name}
                </p>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <label
                    className={`cursor-pointer rounded-md px-2 py-1 text-center text-[10px] font-bold text-white ${
                      busy ? "bg-slate-400" : "bg-blue-600 hover:bg-blue-700"
                    }`}
                  >
                    {busy ? "Uploading..." : b.logo_url ? "Change" : "Upload"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={busy}
                      onChange={(e) => uploadBrandLogo(b.name, e)}
                    />
                  </label>
                  {b.logo_url && (
                    <button
                      type="button"
                      onClick={() => removeBrandLogo(b.name)}
                      className="text-[10px] font-bold text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ---------- Category images ---------- */}
      <div className="space-y-2 border-t border-slate-100 pt-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Category Images ({categories.length})
          </h3>
          <p className="text-[11px] text-slate-500">
            Shown in the round Categories row. Without an image, the first
            product photo is used.
          </p>
        </div>
        <div className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
          {categories.map((c) => {
            const busy = busyKey === `cat:${c.id}`;
            return (
              <div
                key={c.id}
                className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 p-2.5"
              >
                <Thumb url={c.image_url} round size="h-12 w-12" />
                <p className="min-w-0 flex-1 truncate text-xs font-bold text-slate-900">
                  {c.name}
                </p>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <label
                    className={`cursor-pointer rounded-md px-2 py-1 text-center text-[10px] font-bold text-white ${
                      busy ? "bg-slate-400" : "bg-indigo-600 hover:bg-indigo-700"
                    }`}
                  >
                    {busy ? "Uploading..." : c.image_url ? "Change" : "Upload"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={busy}
                      onChange={(e) => uploadCategoryImage(c, e)}
                    />
                  </label>
                  {c.image_url && (
                    <button
                      type="button"
                      onClick={() => removeCategoryImage(c)}
                      className="text-[10px] font-bold text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}