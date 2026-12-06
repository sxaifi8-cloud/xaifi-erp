// src/app/store/manage/page.tsx
"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import StoreMediaManager from "@/components/StoreMediaManager";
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
  ImagePlus,
  Search,
  Wallet,
  ClipboardCheck,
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
  image_url: string | null;
  unit: string;
  pack_size: string | null;
  case_qty: number | null;
  cost_price: number;
  sale_price: number;
  qty_on_hand: number;
}

interface OrderRow {
  id: string;
  invoice_no: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  total: number;
  paid_amount: number | null;
  payment_channel: string | null;
  payment_reference: string | null;
  payment_status: string | null;
  delivery_status: string | null;
  order_source: string | null;
  created_at: string | null;
}

const CHANNEL_LABELS: Record<string, string> = {
  cod: "Cash on Delivery",
  jazzcash: "JazzCash",
  easypaisa: "Easypaisa",
  bank: "Bank Transfer",
  other: "Other",
};

function toWaNumber(raw: string | null): string {
  const d = (raw || "").replace(/[^0-9]/g, "");
  if (!d) return "";
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0")) return "92" + d.slice(1);
  return d;
}

// ---- Receipt branding (keep in sync with the storefront page) ----
const STORE_NAME = "Xaifi Store";
// Paste your logo image link here (e.g. a Cloudinary URL). Leave empty to show the "XE" badge.
const STORE_LOGO_URL = "";

function fmtMoney(n: number): string {
  return (
    "Rs " +
    Number(n || 0).toLocaleString("en-PK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function escapeHtml(v: string): string {
  return v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

// Resize + compress image in the browser so uploads stay small for customers on mobile data
async function resizeImage(file: File, maxSize = 800): Promise<Blob> {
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
      canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.82)
    );
  } catch {
    return file;
  }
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

  // Payment methods shown at storefront checkout
  const [codEnabled, setCodEnabled] = useState(true);
  const [jazzcashNumber, setJazzcashNumber] = useState("");
  const [easypaisaNumber, setEasypaisaNumber] = useState("");
  const [accountTitle, setAccountTitle] = useState("");
  const [bankDetails, setBankDetails] = useState("");
  const [otherLabel, setOtherLabel] = useState("");
  const [otherDetails, setOtherDetails] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);

  // Online orders & payment verification
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [orderFilter, setOrderFilter] = useState<
    "needs_action" | "all"
  >("needs_action");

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
  const [prodImageFile, setProdImageFile] = useState<File | null>(null);
  const [prodImagePreview, setProdImagePreview] = useState<string | null>(null);
  const [imageInputKey, setImageInputKey] = useState(0);
  const [savingProd, setSavingProd] = useState(false);

  // Product list: search + per-row image upload
  const [productSearch, setProductSearch] = useState("");
  const [uploadingProductId, setUploadingProductId] = useState<string | null>(
    null
  );

  // 3. Add Promotion Form State
  const [promoTitle, setPromoTitle] = useState("");
  const [promoDesc, setPromoDesc] = useState("");
  const [promoMinOrder, setPromoMinOrder] = useState("0");
  const [promoDiscountAmt, setPromoDiscountAmt] = useState("0");
  const [promoDiscountPct, setPromoDiscountPct] = useState("0");
  const [savingPromo, setSavingPromo] = useState(false);

  const loadManageData = useCallback(async () => {
    setLoading(true);
    const [catRes, promoRes, prodRes, settingsRes, ordersRes] = await Promise.all([
      supabase.from("categories").select("*").order("name", { ascending: true }),
      supabase
        .from("promotions")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("products")
        .select(
          "id, name, category, brand, image_url, unit, pack_size, case_qty, cost_price, sale_price, qty_on_hand"
        )
        .order("name", { ascending: true }),
      supabase
        .from("store_settings")
        .select(
          "helpline_number, helpline_label, payment_cod_enabled, jazzcash_number, easypaisa_number, payment_account_title, bank_details, other_payment_label, other_payment_details"
        )
        .eq("id", "default")
        .maybeSingle(),
      supabase
        .from("sales")
        .select(
          "id, invoice_no, customer_name, customer_phone, total, paid_amount, payment_channel, payment_reference, payment_status, delivery_status, order_source, created_at"
        )
        .in("order_source", ["storefront", "order_booker"])
        .order("created_at", { ascending: false })
        .limit(40),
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
      setCodEnabled(settingsRes.data.payment_cod_enabled ?? true);
      setJazzcashNumber(settingsRes.data.jazzcash_number ?? "");
      setEasypaisaNumber(settingsRes.data.easypaisa_number ?? "");
      setAccountTitle(settingsRes.data.payment_account_title ?? "");
      setBankDetails(settingsRes.data.bank_details ?? "");
      setOtherLabel(settingsRes.data.other_payment_label ?? "");
      setOtherDetails(settingsRes.data.other_payment_details ?? "");
    }

    if (!ordersRes.error) {
      setOrders((ordersRes.data as OrderRow[]) ?? []);
    }

    if (!prodCategory && loadedCats.length > 0) {
      setProdCategory(loadedCats[0].name);
    }
    setLoading(false);
  }, [supabase, prodCategory]);

  useEffect(() => {
    loadManageData();
  }, [loadManageData]);

  // Upload an image to Cloudinary, then save its URL on the product
  const uploadProductImage = async (
    productId: string,
    file: File
  ): Promise<string> => {
    if (!CLOUD_NAME || !UPLOAD_PRESET) {
      throw new Error(
        "Cloudinary env variables missing. Check .env.local and restart the server."
      );
    }

    const blob = await resizeImage(file);

    const form = new FormData();
    form.append("file", blob, "product.jpg");
    form.append("upload_preset", UPLOAD_PRESET);
    form.append("tags", `product-${productId}`);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
      { method: "POST", body: form }
    );
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json?.error?.message || "Cloudinary upload failed");
    }

    const url = json.secure_url as string;

    const { error: dbErr } = await supabase
      .from("products")
      .update({ image_url: url })
      .eq("id", productId);
    if (dbErr) throw new Error(dbErr.message);

    return url;
  };

  const handleRowImageChange = async (
    product: ProductSummary,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("Please choose an image file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      alert("Image is too large (max 10 MB).");
      return;
    }

    setUploadingProductId(product.id);
    try {
      const url = await uploadProductImage(product.id, file);
      setProducts((prev) =>
        prev.map((x) => (x.id === product.id ? { ...x, image_url: url } : x))
      );
      setStatusBanner(`Image updated for "${product.name}".`);
    } catch (err) {
      alert(
        `Image upload failed: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    }
    setUploadingProductId(null);
  };

  const handleRemoveRowImage = async (product: ProductSummary) => {
    if (!confirm(`Remove image for "${product.name}"?`)) return;
    const { error } = await supabase
      .from("products")
      .update({ image_url: null })
      .eq("id", product.id);
    if (error) {
      alert(`Could not remove image: ${error.message}`);
      return;
    }
    setProducts((prev) =>
      prev.map((x) => (x.id === product.id ? { ...x, image_url: null } : x))
    );
    setStatusBanner(`Image removed for "${product.name}".`);
  };

  const handleNewProductImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setProdImageFile(null);
      setProdImagePreview(null);
      return;
    }
    if (!file.type.startsWith("image/")) {
      alert("Please choose an image file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      alert("Image is too large (max 10 MB).");
      return;
    }
    setProdImageFile(file);
    setProdImagePreview(URL.createObjectURL(file));
  };

  const clearNewProductImage = () => {
    setProdImageFile(null);
    setProdImagePreview(null);
    setImageInputKey((k) => k + 1);
  };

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

  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPayment(true);
    const { error } = await supabase.from("store_settings").upsert({
      id: "default",
      payment_cod_enabled: codEnabled,
      jazzcash_number: jazzcashNumber.trim() || null,
      easypaisa_number: easypaisaNumber.trim() || null,
      payment_account_title: accountTitle.trim() || null,
      bank_details: bankDetails.trim() || null,
      other_payment_label: otherLabel.trim() || null,
      other_payment_details: otherDetails.trim() || null,
      updated_at: new Date().toISOString(),
    });
    setSavingPayment(false);

    if (error) {
      alert(`Failed to save payment settings: ${error.message}`);
      return;
    }
    setStatusBanner("Payment methods saved. Customers will see them at checkout.");
    await loadManageData();
  };

  const updatePaymentStatus = async (
    order: OrderRow,
    status: "paid" | "unpaid" | "rejected"
  ) => {
    const patch =
      status === "paid"
        ? { payment_status: "paid", paid_amount: Number(order.total) }
        : { payment_status: status, paid_amount: 0 };
    const { error } = await supabase
      .from("sales")
      .update(patch)
      .eq("id", order.id);
    if (error) {
      alert(`Could not update payment: ${error.message}`);
      return;
    }
    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, ...patch } : o))
    );
    setStatusBanner(
      `${order.invoice_no || "Order"} marked as ${status === "paid" ? "PAID" : status.toUpperCase()}.`
    );
  };

  // Admin: print a full receipt for an order (use "Save as PDF" in the print dialog)
  const printOrderReceipt = async (order: OrderRow) => {
    // Open the window immediately so the browser does not block the pop-up
    const w = window.open("", "_blank", "width=420,height=720");
    if (!w) {
      alert("Please allow pop-ups to print the receipt.");
      return;
    }
    w.document.write(
      "<p style='font-family:Arial,sans-serif;padding:20px'>Preparing receipt...</p>"
    );

    try {
      const [saleRes, itemsRes] = await Promise.all([
        supabase.from("sales").select("*").eq("id", order.id).single(),
        supabase
          .from("sale_items")
          .select("product_id, qty, unit_price, line_total")
          .eq("sale_id", order.id),
      ]);
      if (saleRes.error || !saleRes.data) {
        throw new Error(saleRes.error?.message || "Order not found");
      }
      const sale = saleRes.data as Record<string, string | number | null>;
      const items = (itemsRes.data ?? []) as {
        product_id: string;
        qty: number;
        unit_price: number;
        line_total: number;
      }[];

      const ids = Array.from(new Set(items.map((i) => i.product_id)));
      const prodMap = new Map<string, { name: string; unit: string }>();
      if (ids.length > 0) {
        const { data: prods } = await supabase
          .from("products")
          .select("id, name, unit")
          .in("id", ids);
        (prods ?? []).forEach((pr: { id: string; name: string; unit: string }) =>
          prodMap.set(pr.id, { name: pr.name, unit: pr.unit })
        );
      }

      const rows = items
        .map((it) => {
          const pr = prodMap.get(it.product_id);
          return `<tr><td>${escapeHtml(pr?.name || "Item")}<br><small>${Number(it.qty)} ${escapeHtml(pr?.unit || "")} @ ${fmtMoney(Number(it.unit_price))}</small></td><td class="r">${fmtMoney(Number(it.line_total))}</td></tr>`;
        })
        .join("");

      const total = Number(sale.total || 0);
      const paid = Number(sale.paid_amount || 0);
      const discount = Number(sale.discount || 0);
      const subtotal = Number(sale.subtotal || total + discount);
      const status = String(sale.payment_status || "unpaid").toUpperCase();
      const channel =
        CHANNEL_LABELS[String(sale.payment_channel || "cod")] ||
        String(sale.payment_channel || "");
      const address =
        [sale.delivery_zone, sale.delivery_address]
          .filter(Boolean)
          .join(", ") || "-";
      const dateText = sale.created_at
        ? new Date(String(sale.created_at)).toLocaleString("en-PK", {
            dateStyle: "medium",
            timeStyle: "short",
          })
        : "";
      const logo = STORE_LOGO_URL
        ? `<img src="${escapeHtml(STORE_LOGO_URL)}" alt="" style="height:44px;width:44px;object-fit:contain;border-radius:8px">`
        : `<div class="badge">XE</div>`;

      const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${escapeHtml(String(sale.invoice_no || ""))}</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:0;padding:20px;font-size:13px}
.wrap{max-width:360px;margin:0 auto}
.head{display:flex;align-items:center;gap:12px;border-bottom:2px dashed #cbd5e1;padding-bottom:12px}
.badge{height:44px;width:44px;border-radius:10px;background:#2563eb;color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center}
h1{font-size:17px;margin:0}.sub{font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#64748b}
.meta{margin-left:auto;text-align:right;font-size:11px}
h3{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#64748b;margin:14px 0 4px}
table{width:100%;border-collapse:collapse}td{padding:6px 0;border-bottom:1px solid #e2e8f0;vertical-align:top}
td small{color:#64748b}.r{text-align:right;white-space:nowrap}
.tot td{border:none;padding:3px 0}.grand td{font-size:15px;font-weight:800;border-top:2px solid #0f172a;padding-top:8px}
.foot{text-align:center;color:#64748b;font-size:11px;margin-top:16px;border-top:2px dashed #cbd5e1;padding-top:12px}
</style></head><body><div class="wrap">
<div class="head">${logo}<div><h1>${escapeHtml(STORE_NAME)}</h1><div class="sub">Order Receipt</div></div>
<div class="meta"><b>${escapeHtml(String(sale.invoice_no || ""))}</b><br>${escapeHtml(dateText)}</div></div>
<h3>Customer</h3><div>${escapeHtml(String(sale.customer_name || "Customer"))}<br>${escapeHtml(String(sale.customer_phone || ""))}<br>${escapeHtml(address)}</div>
<h3>Items</h3><table>${rows || '<tr><td>No items found</td><td></td></tr>'}</table>
<table class="tot"><tr><td>Subtotal</td><td class="r">${fmtMoney(subtotal)}</td></tr>
${discount > 0 ? `<tr><td>Discount</td><td class="r">-${fmtMoney(discount)}</td></tr>` : ""}
<tr class="grand"><td>TOTAL</td><td class="r">${fmtMoney(total)}</td></tr>
<tr><td>Paid</td><td class="r">${fmtMoney(paid)}</td></tr>
<tr><td><b>Balance Due</b></td><td class="r"><b>${fmtMoney(Math.max(0, total - paid))}</b></td></tr></table>
<h3>Payment</h3><div>${escapeHtml(channel)}${sale.payment_reference ? `<br>Ref: ${escapeHtml(String(sale.payment_reference))}` : ""}<br>Status: ${escapeHtml(status)}</div>
<div class="foot">Thank you for your order!</div></div></body></html>`;

      w.document.open();
      w.document.write(html);
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 400);
    } catch (err) {
      w.close();
      alert(
        `Could not prepare receipt: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    }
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

    const { data: newRow, error } = await supabase
      .from("products")
      .insert(payload)
      .select("id")
      .single();

    if (error || !newRow) {
      setSavingProd(false);
      alert(`Failed to add product: ${error?.message || "Unknown error"}`);
      return;
    }

    let imageNote = "";
    if (prodImageFile) {
      try {
        await uploadProductImage(newRow.id as string, prodImageFile);
        imageNote = " with image";
      } catch (err) {
        imageNote = " (image upload failed, add it from the list below)";
        alert(
          `Product saved, but image upload failed: ${err instanceof Error ? err.message : "Unknown error"}`
        );
      }
    }
    setSavingProd(false);

    setProdName("");
    setProdBarcode("");
    setProdPackSize("");
    setProdCaseQty("1");
    setProdOpeningStock("0");
    clearNewProductImage();
    setStatusBanner(
      `Product added to "${chosenCategory}"${imageNote}, case/pack size ${caseQtyNum}.`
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

  const visibleProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.brand || "").toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const visibleOrders = useMemo(() => {
    if (orderFilter === "all") return orders;
    return orders.filter(
      (o) => o.payment_status !== "paid" && o.payment_status !== "rejected"
    );
  }, [orders, orderFilter]);

  const productsWithoutImage = useMemo(
    () => products.filter((p) => !p.image_url).length,
    [products]
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Storefront & Catalog Setup
          </h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            Manage storefront helpline, banners, brand logos, categories, custom-sized products, images & promos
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

      {/* Storefront banners, brand logos & category images */}
      <StoreMediaManager />

      {/* Payment Methods Settings */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Wallet className="h-5 w-5 text-emerald-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Checkout Payment Methods
            </h2>
            <p className="text-xs text-slate-500">
              JazzCash, Easypaisa, Bank and Other always show at checkout. If details are blank, customers are asked to WhatsApp you for them from customers
            </p>
          </div>
        </div>

        <form onSubmit={handleSavePaymentSettings} className="space-y-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={codEnabled}
              onChange={(e) => setCodEnabled(e.target.checked)}
              className="h-4 w-4"
            />
            Enable Cash on Delivery
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                JazzCash Number
              </label>
              <input
                type="text"
                value={jazzcashNumber}
                onChange={(e) => setJazzcashNumber(e.target.value)}
                placeholder="03XX XXXXXXX"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Easypaisa Number
              </label>
              <input
                type="text"
                value={easypaisaNumber}
                onChange={(e) => setEasypaisaNumber(e.target.value)}
                placeholder="03XX XXXXXXX"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Account Title
              </label>
              <input
                type="text"
                value={accountTitle}
                onChange={(e) => setAccountTitle(e.target.value)}
                placeholder="Name on the account"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Bank Transfer Details
            </label>
            <textarea
              value={bankDetails}
              onChange={(e) => setBankDetails(e.target.value)}
              rows={3}
              placeholder={"Bank name\nAccount title\nAccount no / IBAN"}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                "Other" Method Name
              </label>
              <input
                type="text"
                value={otherLabel}
                onChange={(e) => setOtherLabel(e.target.value)}
                placeholder="e.g. SadaPay / NayaPay"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                "Other" Method Details
              </label>
              <textarea
                value={otherDetails}
                onChange={(e) => setOtherDetails(e.target.value)}
                rows={2}
                placeholder="Account number / instructions"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPayment}
            className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {savingPayment ? "Saving..." : "Save Payment Methods"}
          </button>
        </form>
      </div>

      {/* Online Orders & Payment Verification */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-blue-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Online Orders & Payment Verification
              </h2>
              <p className="text-xs text-slate-500">
                Check the Transaction ID in your JazzCash / Easypaisa / bank app, then mark paid
              </p>
            </div>
          </div>
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setOrderFilter("needs_action")}
              className={`rounded-md px-2.5 py-1 ${
                orderFilter === "needs_action"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600"
              }`}
            >
              Needs payment check
            </button>
            <button
              type="button"
              onClick={() => setOrderFilter("all")}
              className={`rounded-md px-2.5 py-1 ${
                orderFilter === "all" ? "bg-blue-600 text-white" : "text-slate-600"
              }`}
            >
              All recent
            </button>
          </div>
        </div>

        <div className="max-h-[28rem] space-y-2 overflow-y-auto">
          {visibleOrders.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No orders to show.
            </p>
          ) : (
            visibleOrders.map((o) => {
              const status = o.payment_status || "unpaid";
              const badge =
                status === "paid"
                  ? "bg-emerald-100 text-emerald-800"
                  : status === "pending"
                    ? "bg-amber-100 text-amber-800"
                    : status === "rejected"
                      ? "bg-rose-100 text-rose-700"
                      : "bg-slate-200 text-slate-700";
              const wa = toWaNumber(o.customer_phone);
              return (
                <div
                  key={o.id}
                  className="flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-bold text-slate-900">
                      {o.invoice_no || "Order"} · {o.customer_name || "Customer"}
                      <span
                        className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${badge}`}
                      >
                        {status}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Total <strong>{Number(o.total).toFixed(2)}</strong> ·{" "}
                      {CHANNEL_LABELS[o.payment_channel || "cod"] ||
                        o.payment_channel}
                      {o.payment_reference && (
                        <>
                          {" "}
                          · Ref:{" "}
                          <span className="font-mono font-bold">
                            {o.payment_reference}
                          </span>
                        </>
                      )}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {o.customer_phone || "No phone"}
                      {o.created_at
                        ? ` · ${new Date(o.created_at).toLocaleString()}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {wa && (
                      <a
                        href={`https://wa.me/${wa}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => printOrderReceipt(o)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                    >
                      Print
                    </button>
                    {status !== "paid" && (
                      <button
                        type="button"
                        onClick={() => updatePaymentStatus(o, "paid")}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                      >
                        Mark Paid
                      </button>
                    )}
                    {status === "pending" && (
                      <button
                        type="button"
                        onClick={() => updatePaymentStatus(o, "rejected")}
                        className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                      >
                        Reject
                      </button>
                    )}
                    {status === "paid" && (
                      <button
                        type="button"
                        onClick={() => updatePaymentStatus(o, "unpaid")}
                        className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
                      >
                        Undo
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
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

      {/* 3. Add Product Inside Category with Custom Case / Pack Size + Image */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <PackagePlus className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Add Product to Category & Customize Item Size
            </h2>
            <p className="text-xs text-slate-500">
              Set custom case/pack size (e.g., 72 pieces per case, 24 per carton, 1000 ml/g) and add a product photo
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

          {/* Product image picker */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white text-[10px] font-semibold text-slate-400">
              {prodImagePreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={prodImagePreview}
                  alt="Preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                "No image"
              )}
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">
                Product Image (Optional)
              </p>
              <p className="text-[11px] text-slate-500">
                Square photos look best. Images are automatically resized for fast loading.
              </p>
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-900">
                  <ImagePlus className="h-3.5 w-3.5" />
                  {prodImageFile ? "Change Image" : "Choose Image"}
                  <input
                    key={imageInputKey}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleNewProductImagePick}
                  />
                </label>
                {prodImageFile && (
                  <button
                    type="button"
                    onClick={clearNewProductImage}
                    className="rounded-lg px-2 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50"
                  >
                    Remove
                  </button>
                )}
              </div>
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

        {/* Products list with images */}
        <div className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Product Images ({products.length} products)
              </h3>
              <p className="text-[11px] text-slate-500">
                {productsWithoutImage > 0
                  ? `${productsWithoutImage} product${productsWithoutImage === 1 ? "" : "s"} still without an image`
                  : "All products have images"}
              </p>
            </div>
            <div className="relative sm:w-64">
              <Search className="absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search product, category or brand"
                className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-8 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[32rem] overflow-auto rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 font-bold text-slate-700">
                <tr>
                  <th className="px-3 py-2">Image</th>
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
                    <td
                      colSpan={7}
                      className="px-3 py-6 text-center text-slate-400"
                    >
                      Loading products...
                    </td>
                  </tr>
                ) : visibleProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-6 text-center text-slate-400"
                    >
                      No products found.
                    </td>
                  </tr>
                ) : (
                  visibleProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 text-[9px] font-semibold text-slate-400">
                            {p.image_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={p.image_url}
                                alt={p.name}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              "None"
                            )}
                          </div>
                          <div className="flex flex-col gap-1">
                            <label
                              className={`cursor-pointer rounded-md px-2 py-1 text-center text-[10px] font-bold text-white ${
                                uploadingProductId === p.id
                                  ? "bg-slate-400"
                                  : "bg-blue-600 hover:bg-blue-700"
                              }`}
                            >
                              {uploadingProductId === p.id
                                ? "Uploading..."
                                : p.image_url
                                  ? "Change"
                                  : "Upload"}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={uploadingProductId === p.id}
                                onChange={(e) => handleRowImageChange(p, e)}
                              />
                            </label>
                            {p.image_url && (
                              <button
                                type="button"
                                onClick={() => handleRemoveRowImage(p)}
                                className="text-[10px] font-bold text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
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
    </div>
  );
}