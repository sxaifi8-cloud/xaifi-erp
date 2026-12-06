// src/app/store/page.tsx
"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import CircleMarquee, { type MarqueeItem } from "@/components/CircleMarquee";
import {
  HeroSlider,
  PromoSections,
  type StoreBanner,
} from "@/components/StoreBanners";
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
  LogIn,
  LogOut,
  Mail,
  Lock,
  ArrowLeft,
  Banknote,
  Smartphone,
  Landmark,
  CreditCard,
  Check,
} from "lucide-react";
import type { User as AuthUser } from "@supabase/supabase-js";

interface Product {
  id: string;
  sku: string | null;
  barcode: string | null;
  name: string;
  category: string;
  brand?: string | null;
  image_url?: string | null;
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
  image_url?: string | null;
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

type PaymentChannel = "cod" | "jazzcash" | "easypaisa" | "bank" | "other";

interface StoreSettings {
  helpline_number: string | null;
  helpline_label: string | null;
  payment_cod_enabled: boolean;
  jazzcash_number: string | null;
  easypaisa_number: string | null;
  payment_account_title: string | null;
  bank_details: string | null;
  other_payment_label: string | null;
  other_payment_details: string | null;
}

interface ReceiptItem {
  name: string;
  mode: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

interface LastOrder {
  invoiceNo: string;
  total: number;
  channel: PaymentChannel;
  channelLabel: string;
  dateText: string;
  customerName: string;
  customerPhone: string;
  address: string;
  items: ReceiptItem[];
  subtotal: number;
  discount: number;
  reference: string;
  statusText: string;
  waText: string;
}

// Converts a local number (03xx...) to WhatsApp international format (92xxx...)
function toWaNumber(raw: string | null): string {
  const d = (raw || "").replace(/[^0-9]/g, "");
  if (!d) return "";
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0")) return "92" + d.slice(1);
  return d;
}

// ---- Receipt branding (edit these two lines) ----
const STORE_NAME = "Xaifi Store";
// Paste your logo image link here (e.g. a Cloudinary URL). Leave empty to show the "XE" badge.
const STORE_LOGO_URL = "";

// Cart is kept in sessionStorage so it survives moving between / , /brand/x and /category/y
const CART_STORAGE_KEY = "xaifi_cart_v1";

function fmtMoney(n: number): string {
  return (
    "Rs " +
    Number(n).toLocaleString("en-PK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

// Receipt-style WhatsApp message (WhatsApp text cannot carry an image/logo)
function buildWaReceipt(o: Omit<LastOrder, "waText">): string {
  const line = "━━━━━━━━━━━━━━━";
  const items = o.items
    .map(
      (it, i) =>
        `${i + 1}. *${it.name}*\n    ${it.mode} × ${it.qty} @ ${fmtMoney(it.unitPrice)} = ${fmtMoney(it.lineTotal)}`
    )
    .join("\n");
  return [
    `🧾 *${STORE_NAME.toUpperCase()}*`,
    "_Order Receipt_",
    line,
    `*Order No:* ${o.invoiceNo}`,
    `*Date:* ${o.dateText}`,
    "",
    "👤 *CUSTOMER*",
    `Name: ${o.customerName}`,
    `Phone: ${o.customerPhone}`,
    `Address: ${o.address}`,
    "",
    "🛒 *ITEMS*",
    items,
    line,
    `Subtotal: ${fmtMoney(o.subtotal)}`,
    ...(o.discount > 0 ? [`Discount: -${fmtMoney(o.discount)}`] : []),
    `*TOTAL: ${fmtMoney(o.total)}*`,
    "",
    "💳 *PAYMENT*",
    `Method: ${o.channelLabel}`,
    ...(o.reference ? [`Ref: ${o.reference}`] : []),
    `Status: ${o.statusText}`,
    line,
    "Thank you for your order! 🙏",
  ].join("\n");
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

// Cloudinary delivery optimisation (auto format + quality + size). Other URLs pass through unchanged.
function cdnImage(url: string, size: number, fit: "fill" | "limit" = "fill") {
  if (!url.includes("res.cloudinary.com") || !url.includes("/upload/")) {
    return url;
  }
  const t =
    fit === "fill"
      ? `f_auto,q_auto,w_${size},h_${size},c_fill`
      : `f_auto,q_auto,w_${size},c_limit`;
  return url.replace("/upload/", `/upload/${t}/`);
}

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

// Builds a cart line for a product (used when restoring a saved cart)
function makeCartLine(
  product: Product,
  mode: "case" | "piece",
  qty: number
): StoreCartLine {
  const caseMult = getCaseMultiplier(product);
  const baseMult = mode === "case" ? caseMult : 1;
  const baseCost = Number(product.cost_price) || 0;
  const baseSale = Number(product.sale_price) || 0;
  return {
    lineKey: `${product.id}::${mode}`,
    product,
    mode,
    modeLabel:
      mode === "case"
        ? `Case (${caseMult} ${product.unit})`
        : `Piece (${product.unit})`,
    baseMultiplier: baseMult,
    qty,
    unitCost: Number((baseCost * baseMult).toFixed(2)),
    unitPrice: Number((baseSale * baseMult).toFixed(2)),
  };
}

export default function StorefrontPage() {
  const supabase = useMemo(() => createClient(), []);
  const pathname = usePathname();
  const router = useRouter();

  // /brand/<name> and /category/<name> open this same storefront pre-filtered
  const routeFilter = useMemo(() => {
    const m = (pathname || "").match(/^\/(brand|category)\/([^/]+)/);
    if (!m) return null;
    let value = m[2];
    try {
      value = decodeURIComponent(value);
    } catch {
      /* keep raw value */
    }
    return { kind: m[1] as "brand" | "category", value };
  }, [pathname]);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [promotions, setPromotions] = useState<PromotionItem[]>(DEFAULT_PROMOS);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>({
    helpline_number: null,
    helpline_label: "Order & Support Helpline",
    payment_cod_enabled: true,
    jazzcash_number: null,
    easypaisa_number: null,
    payment_account_title: null,
    bank_details: null,
    other_payment_label: null,
    other_payment_details: null,
  });
  const [loading, setLoading] = useState(true);
  const [banners, setBanners] = useState<StoreBanner[]>([]);
  const [brandLogos, setBrandLogos] = useState<Record<string, string>>({});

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
  const [zoomImage, setZoomImage] = useState<{
    url: string;
    name: string;
  } | null>(null);

  const [cart, setCart] = useState<StoreCartLine[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [selectedPartyId, setSelectedPartyId] = useState<string>("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [marketingOptIn, setMarketingOptIn] = useState(true);
  const [deliveryZone, setDeliveryZone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [orderSource, setOrderSource] = useState<"storefront" | "order_booker">(
    "storefront"
  );
  const [orderSuccessNo, setOrderSuccessNo] = useState<string | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel | null>(null);
  const [paymentReference, setPaymentReference] = useState("");
  const [lastOrder, setLastOrder] = useState<LastOrder | null>(null);

  // Customer authentication (staff / owner / admin log in from the main /login page)
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authName, setAuthName] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const isCustomer = authUser?.user_metadata?.role === "customer";
  const isStaff = !!authUser && !isCustomer;

  const heroBanners = useMemo(
    () => banners.filter((b) => b.placement === "hero"),
    [banners]
  );
  const promoBanners = useMemo(
    () => banners.filter((b) => b.placement === "promo"),
    [banners]
  );
  const showHeroSlider = !routeFilter && heroBanners.length > 0;

  const loadStoreData = useCallback(async () => {
    setLoading(true);
    const [
      prodRes,
      partyRes,
      catRes,
      promoRes,
      settingsRes,
      bannerRes,
      brandRes,
    ] = await Promise.all([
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
          .select(
            "helpline_number, helpline_label, payment_cod_enabled, jazzcash_number, easypaisa_number, payment_account_title, bank_details, other_payment_label, other_payment_details"
          )
          .eq("id", "default")
          .maybeSingle(),
        supabase
          .from("store_banners")
          .select("*")
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: false }),
        supabase.from("brands").select("name, logo_url"),
      ]);

    // Banners and brand logos are optional (they only exist after running the SQL setup)
    setBanners(
      !bannerRes.error && bannerRes.data
        ? (bannerRes.data as StoreBanner[])
        : []
    );
    const logoMap: Record<string, string> = {};
    if (!brandRes.error && brandRes.data) {
      (brandRes.data as { name: string; logo_url: string | null }[]).forEach(
        (b) => {
          if (b.logo_url) logoMap[b.name] = b.logo_url;
        }
      );
    }
    setBrandLogos(logoMap);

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
        payment_cod_enabled: settingsRes.data.payment_cod_enabled ?? true,
        jazzcash_number: settingsRes.data.jazzcash_number ?? null,
        easypaisa_number: settingsRes.data.easypaisa_number ?? null,
        payment_account_title: settingsRes.data.payment_account_title ?? null,
        bank_details: settingsRes.data.bank_details ?? null,
        other_payment_label: settingsRes.data.other_payment_label ?? null,
        other_payment_details: settingsRes.data.other_payment_details ?? null,
      });
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadStoreData();
  }, [loadStoreData]);

  // Apply the brand / category from the URL (and reset when back on the main store)
  useEffect(() => {
    if (routeFilter?.kind === "brand") {
      setSelectedBrand(routeFilter.value);
      setSelectedCategory("All");
    } else if (routeFilter?.kind === "category") {
      setSelectedCategory(routeFilter.value);
      setSelectedBrand("All");
    } else {
      setSelectedBrand("All");
      setSelectedCategory("All");
    }
    setActiveTab((t) => (t === "categories" ? "home" : t));
    window.scrollTo({ top: 0 });
  }, [routeFilter]);

  // Restore the saved cart once products have loaded
  useEffect(() => {
    if (loading || cartHydrated) return;
    try {
      const raw = sessionStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as {
          productId: string;
          mode: "case" | "piece";
          qty: number;
        }[];
        const restored: StoreCartLine[] = [];
        saved.forEach((s) => {
          const product = products.find((p) => p.id === s.productId);
          if (!product || !(s.qty > 0)) return;
          const line = makeCartLine(product, s.mode, s.qty);
          if (line.qty * line.baseMultiplier <= Number(product.qty_on_hand)) {
            restored.push(line);
          }
        });
        if (restored.length > 0) setCart(restored);
      }
    } catch {
      /* ignore */
    }
    setCartHydrated(true);
  }, [loading, cartHydrated, products]);

  // Save the cart whenever it changes
  useEffect(() => {
    if (!cartHydrated) return;
    try {
      sessionStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify(
          cart.map((c) => ({
            productId: c.product.id,
            mode: c.mode,
            qty: c.qty,
          }))
        )
      );
    } catch {
      /* ignore */
    }
  }, [cart, cartHydrated]);

  // Lock page scroll while the cart sheet is open; Esc closes it
  useEffect(() => {
    if (activeTab !== "cart") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveTab("home");
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [activeTab]);

  // Remember returning customers on this device (name, phone, address)
  useEffect(() => {
    try {
      const raw = localStorage.getItem("xaifi_customer");
      if (!raw) return;
      const d = JSON.parse(raw);
      setCustomerName(d.name || "");
      setCustomerPhone(d.phone || "");
      setCustomerEmail(d.email || "");
      setDeliveryZone(d.zone || "");
      setDeliveryAddress(d.address || "");
      setMarketingOptIn(d.optIn !== false);
    } catch {
      /* ignore */
    }
  }, []);

  // Track the signed-in user and prefill customer details
  useEffect(() => {
    const apply = (u: AuthUser | null) => {
      setAuthUser(u);
      if (u?.user_metadata?.role === "customer") {
        setCustomerName(u.user_metadata.full_name || "Customer");
        setCustomerPhone(u.user_metadata.phone || "");
      }
    };

    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (active) apply(data.user ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      apply(session?.user ?? null);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase]);

  const openAuthModal = (mode: "signin" | "signup" = "signin") => {
    setAuthMode(mode);
    setAuthError(null);
    setAuthNotice(null);
    setShowAuthModal(true);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);

    const email = authEmail.trim();
    if (!email || !authPassword) {
      setAuthError("Please enter your email and password.");
      return;
    }

    setAuthBusy(true);

    if (authMode === "signup") {
      if (!authName.trim()) {
        setAuthBusy(false);
        setAuthError("Please enter your name or shop name.");
        return;
      }
      if (authPassword.length < 6) {
        setAuthBusy(false);
        setAuthError("Password must be at least 6 characters.");
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password: authPassword,
        options: {
          data: {
            role: "customer",
            full_name: authName.trim(),
            phone: authPhone.trim(),
          },
        },
      });
      setAuthBusy(false);
      if (error) {
        setAuthError(error.message);
        return;
      }
      if (!data.session) {
        setAuthNotice(
          "Account created. Please confirm your email, then sign in."
        );
        setAuthMode("signin");
        setAuthPassword("");
        return;
      }
      setShowAuthModal(false);
      setAuthPassword("");
      return;
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: authPassword,
    });
    if (error) {
      setAuthBusy(false);
      setAuthError(error.message);
      return;
    }
    if (data.user?.user_metadata?.role !== "customer") {
      // Staff / owner / admin must use the main login page
      await supabase.auth.signOut();
      setAuthBusy(false);
      setAuthError(
        "This login is for customers only. Staff, owner and admin please use the staff login page."
      );
      return;
    }
    setAuthBusy(false);
    setShowAuthModal(false);
    setAuthPassword("");
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setCustomerName("");
    setCustomerPhone("");
    setSelectedPartyId("");
  };

  // Circular "Brands" items: brand name (falls back to category), photo from its first product with an image
  const brandItems = useMemo<MarqueeItem[]>(() => {
    const map = new Map<string, string | null>();
    products.forEach((p) => {
      const name = ((p.brand && p.brand.trim()) || p.category || "").trim();
      if (!name) return;
      const prev = map.get(name);
      if (prev === undefined) map.set(name, p.image_url ?? null);
      else if (!prev && p.image_url) map.set(name, p.image_url);
    });
    return Array.from(map, ([name, image]) => ({
      id: `brand-${name}`,
      name,
      image: brandLogos[name]
        ? cdnImage(brandLogos[name], 160)
        : image
          ? cdnImage(image, 160)
          : null,
      href: `/brand/${encodeURIComponent(name)}`,
      active: routeFilter?.kind === "brand" && routeFilter.value === name,
    }));
  }, [products, brandLogos, routeFilter]);

  // Circular "Categories" items
  const categoryItems = useMemo<MarqueeItem[]>(() => {
    const names = Array.from(new Set(categories.map((c) => c.name))).filter(
      Boolean
    );
    return names.map((name) => {
      const withImage = products.find(
        (p) => p.category === name && p.image_url
      );
      const ownImage = categories.find((c) => c.name === name)?.image_url;
      const pic = ownImage || withImage?.image_url || null;
      return {
        id: `category-${name}`,
        name,
        image: pic ? cdnImage(pic, 160) : null,
        href: `/category/${encodeURIComponent(name)}`,
        active: routeFilter?.kind === "category" && routeFilter.value === name,
      };
    });
  }, [categories, products, routeFilter]);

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

  const paymentOptions = useMemo(() => {
    const opts: { id: PaymentChannel; label: string; hint: string }[] = [];
    if (storeSettings.payment_cod_enabled) {
      opts.push({
        id: "cod",
        label: "Cash on Delivery",
        hint: "Pay when your order arrives",
      });
    }
    opts.push({
      id: "jazzcash",
      label: "JazzCash",
      hint: "Mobile wallet transfer",
    });
    opts.push({
      id: "easypaisa",
      label: "Easypaisa",
      hint: "Mobile wallet transfer",
    });
    opts.push({
      id: "bank",
      label: "Bank Transfer",
      hint: "Bank account / IBAN / Raast",
    });
    opts.push({
      id: "other",
      label: storeSettings.other_payment_label?.trim() || "Other",
      hint: "SadaPay, NayaPay or other method",
    });
    return opts;
  }, [storeSettings]);

  // No method is pre-selected: the customer must choose one
  const activeChannel: PaymentChannel | null =
    paymentOptions.find((o) => o.id === paymentChannel)?.id ?? null;

  const askDetailsLink = `https://wa.me/${toWaNumber(
    storeSettings.helpline_number
  )}?text=${encodeURIComponent(
    "Hello, please share your payment account details for my order."
  )}`;

  const handlePlaceOrder = async () => {
    if (cart.length === 0) {
      alert("Add items to your cart first.");
      return;
    }
    if (!activeChannel) {
      alert("Please select a payment method.");
      return;
    }
    if (!isStaff) {
      const phoneDigits = customerPhone.replace(/[^0-9]/g, "");
      if (!customerName.trim()) {
        alert("Please enter your name or shop name.");
        return;
      }
      if (phoneDigits.length < 10) {
        alert("Please enter a valid phone number (at least 10 digits).");
        return;
      }
      if (!deliveryAddress.trim()) {
        alert("Please enter your delivery address.");
        return;
      }
      if (activeChannel !== "cod" && paymentReference.trim().length < 4) {
        alert(
          "Please send the payment first, then enter your Transaction ID / reference number."
        );
        return;
      }
    }
    const channel = isStaff ? orderSource : "storefront";
    setPlacingOrder(true);

    const invoiceNo = `ORD-${Date.now().toString().slice(-6)}`;
    const saleId = crypto.randomUUID();
    const { error: saleErr } = await supabase
      .from("sales")
      .insert({
        id: saleId,
        invoice_no: invoiceNo,
        customer_id: selectedPartyId || null,
        customer_name: customerName.trim() || "Shopkeeper / Walk-in",
        customer_phone: customerPhone.trim() || null,
        operator_name:
          channel === "order_booker" ? "Order Booker" : "Storefront Order",
        order_source: channel,
        delivery_zone: deliveryZone.trim() || null,
        delivery_address: deliveryAddress.trim() || null,
        transaction_type: "sale",
        subtotal: rawSubtotal,
        discount: Number(promoSavings.toFixed(2)),
        total: Number(finalOrderAmount.toFixed(2)),
        paid_amount: 0,
        payment_method: "credit",
        payment_channel: activeChannel,
        payment_reference: paymentReference.trim() || null,
        payment_status: activeChannel === "cod" ? "unpaid" : "pending",
        delivery_status: "pending",
        notes:
          appliedPromos.length > 0
            ? `Promos applied: ${appliedPromos.map((p) => p.title).join(", ")}`
            : `${channel === "order_booker" ? "Order Booking" : "Storefront"} Order`,
      })
;

    if (saleErr) {
      setPlacingOrder(false);
      alert(`Could not place order: ${saleErr.message}`);
      return;
    }

    const lineItemsPayload = cart.map((item) => {
      const totalBaseQty = item.qty * item.baseMultiplier;
      const lineTotal = item.qty * item.unitPrice;
      return {
        sale_id: saleId,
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

    // Save customer data for follow-up / retargeting (never blocks the order)
    const cleanPhone = customerPhone.replace(/[^0-9+]/g, "");
    if (cleanPhone) {
      try {
        await supabase.rpc("upsert_customer_lead", {
          p_phone: cleanPhone,
          p_name: customerName.trim(),
          p_email: customerEmail.trim(),
          p_zone: deliveryZone.trim(),
          p_address: deliveryAddress.trim(),
          p_opt_in: marketingOptIn,
          p_order_total: Number(finalOrderAmount.toFixed(2)),
        });
      } catch {
        /* ignore */
      }
    }
    if (!isStaff) {
      try {
        localStorage.setItem(
          "xaifi_customer",
          JSON.stringify({
            name: customerName.trim(),
            phone: customerPhone.trim(),
            email: customerEmail.trim(),
            zone: deliveryZone.trim(),
            address: deliveryAddress.trim(),
            optIn: marketingOptIn,
          })
        );
      } catch {
        /* ignore */
      }
    }

    const channelLabel =
      paymentOptions.find((o) => o.id === activeChannel)?.label ??
      "Cash on Delivery";
    const receiptBase = {
      invoiceNo,
      total: Number(finalOrderAmount.toFixed(2)),
      channel: activeChannel,
      channelLabel,
      dateText: new Date().toLocaleString("en-PK", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
      customerName: customerName.trim() || "-",
      customerPhone: customerPhone.trim() || "-",
      address:
        [deliveryZone.trim(), deliveryAddress.trim()]
          .filter(Boolean)
          .join(", ") || "-",
      items: cart.map((i) => ({
        name: i.product.name,
        mode: i.modeLabel,
        qty: i.qty,
        unitPrice: i.unitPrice,
        lineTotal: Number((i.qty * i.unitPrice).toFixed(2)),
      })),
      subtotal: Number(rawSubtotal.toFixed(2)),
      discount: Number(promoSavings.toFixed(2)),
      reference: activeChannel !== "cod" ? paymentReference.trim() : "",
      statusText:
        activeChannel === "cod"
          ? "Cash on Delivery (pay on arrival)"
          : "Payment pending verification",
    };
    setLastOrder({ ...receiptBase, waText: buildWaReceipt(receiptBase) });
    setOrderSuccessNo(invoiceNo);
    setPaymentReference("");
    setCart([]);
    setActiveTab("home");
    window.scrollTo({ top: 0, behavior: "smooth" });
    await loadStoreData();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-36">
      {/* Top Blue Storefront Header + Search */}
      <div className="overflow-hidden rounded-2xl bg-blue-600 text-white shadow-sm">
        <div className="flex items-center gap-2 p-3">
          {routeFilter && (
            <button
              type="button"
              onClick={() => {
                if (window.history.length > 1) router.back();
                else router.push("/store");
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white hover:bg-blue-800"
              aria-label="Go back"
              title="Back"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setActiveTab("home");
              setSearch("");
              router.push("/store");
            }}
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

          {authUser ? (
            <button
              type="button"
              onClick={handleLogout}
              title="Log out"
              className="flex h-10 shrink-0 items-center gap-1 rounded-xl bg-blue-700 px-2.5 text-[11px] font-bold text-white hover:bg-blue-800"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden max-w-24 truncate sm:inline">
                {isCustomer
                  ? authUser.user_metadata?.full_name || "Logout"
                  : "Logout"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal("signin")}
              className="flex h-10 shrink-0 items-center gap-1 rounded-xl bg-white/15 px-2.5 text-[11px] font-bold text-white hover:bg-white/25"
            >
              <LogIn className="h-4 w-4" />
              <span>Login</span>
            </button>
          )}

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

        {/* Hero Offer Banner (default, hidden when image banners are uploaded) */}
        {!showHeroSlider && (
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
        )}
      </div>

      {/* Uploaded top slider banners */}
      {showHeroSlider && <HeroSlider banners={heroBanners} />}

      {/* Order Receipt Card */}
      {orderSuccessNo && lastOrder && (
        <div className="overflow-hidden rounded-2xl border border-emerald-300 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-2 bg-emerald-600 px-4 py-2.5 text-white">
            <span className="flex items-center gap-1.5 text-xs font-extrabold">
              <CheckCircle2 className="h-4 w-4" />
              Order Confirmed
            </span>
            <button
              type="button"
              onClick={() => {
                setOrderSuccessNo(null);
                setLastOrder(null);
              }}
              className="rounded-lg p-1 text-white hover:bg-white/20"
              aria-label="Dismiss receipt"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3 p-4 text-xs text-slate-800">
            <div className="flex items-center gap-3 border-b border-dashed border-slate-300 pb-3">
              {STORE_LOGO_URL ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={STORE_LOGO_URL}
                  alt={STORE_NAME}
                  className="h-11 w-11 rounded-xl object-contain"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-sm font-extrabold text-white">
                  XE
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold text-slate-900">
                  {STORE_NAME}
                </p>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Order Receipt
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono text-[11px] font-extrabold text-slate-900">
                  {lastOrder.invoiceNo}
                </p>
                <p className="text-[10px] text-slate-500">
                  {lastOrder.dateText}
                </p>
              </div>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Customer
              </p>
              <p className="font-bold text-slate-900">
                {lastOrder.customerName}
              </p>
              <p className="text-slate-600">{lastOrder.customerPhone}</p>
              <p className="text-slate-600">{lastOrder.address}</p>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Items
              </p>
              <div className="divide-y divide-slate-100">
                {lastOrder.items.map((it, i) => (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-3 py-1.5"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">{it.name}</p>
                      <p className="text-[10px] text-slate-500">
                        {it.mode} × {it.qty} @ {fmtMoney(it.unitPrice)}
                      </p>
                    </div>
                    <p className="shrink-0 font-bold">
                      {fmtMoney(it.lineTotal)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1 border-t border-slate-200 pt-2">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{fmtMoney(lastOrder.subtotal)}</span>
              </div>
              {lastOrder.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>-{fmtMoney(lastOrder.discount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-900 pt-1.5 text-sm font-extrabold text-slate-900">
                <span>TOTAL</span>
                <span>{fmtMoney(lastOrder.total)}</span>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Payment
              </p>
              <p className="font-bold text-slate-900">
                {lastOrder.channelLabel}
                {lastOrder.reference && (
                  <span className="ml-1 font-mono text-[11px] font-semibold text-slate-600">
                    (Ref: {lastOrder.reference})
                  </span>
                )}
              </p>
              <p className="text-[11px] text-slate-600">
                {lastOrder.channel === "cod"
                  ? `Please keep ${fmtMoney(lastOrder.total)} ready for the delivery person.`
                  : "We will verify your payment shortly. Send your payment screenshot on WhatsApp to speed things up."}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <a
                href={`https://wa.me/${toWaNumber(storeSettings.helpline_number)}?text=${encodeURIComponent(lastOrder.waText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                Send receipt on WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Quick Action Pills: Orders, Flash Sale, All Items */}
      <div className={`grid gap-2 ${isStaff ? "grid-cols-3" : "grid-cols-2"}`}>
        {isStaff && (
        <Link
          href="/sales"
          className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-2xs hover:bg-slate-50"
        >
          <Layers className="h-3.5 w-3.5 text-blue-600" />
          <span>Orders & Delivery</span>
        </Link>
        )}
        <button
          type="button"
          onClick={() => setActiveTab("offers")}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 shadow-2xs hover:bg-amber-100"
        >
          <Percent className="h-3.5 w-3.5 text-amber-600" />
          <span>Flash Sale</span>
        </button>
        <Link
          href="/store"
          onClick={() => {
            setSearch("");
            setActiveTab("home");
          }}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-900 shadow-2xs hover:bg-indigo-100"
        >
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
          <span>All Items</span>
        </Link>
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

      {/* CART SCREEN (full-screen sheet) */}
      {activeTab === "cart" && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-100">
          <div className="sticky top-0 z-20 border-b border-slate-200 bg-white shadow-xs">
            <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3 py-2.5">
              <button
                type="button"
                onClick={() => setActiveTab("home")}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <div className="text-center">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Your Cart
                </h2>
                <p className="text-[10px] text-slate-500">
                  {totalCartUnits} unit{totalCartUnits === 1 ? "" : "s"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("home")}
                aria-label="Close cart"
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="mx-auto max-w-2xl space-y-4 p-3 pb-10">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Order Summary
              </h3>
              {isStaff && (
                <p className="text-[11px] text-slate-500">
                  Shopkeeper Margin: <strong>+{totalMargin.toFixed(2)}</strong>
                </p>
              )}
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
            {isStaff && (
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
            )}

            <div
              className={`grid grid-cols-1 gap-2.5 ${isStaff ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}
            >
              {isStaff && (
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
              )}

              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <User className="h-3 w-3" /> Shop / Customer Name{!isStaff && " *"}
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your name or shop name"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <Phone className="h-3 w-3" /> Phone Number{!isStaff && " *"}
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="03XX XXXXXXX (for order updates)"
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
                  Delivery Address{!isStaff && " *"}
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

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <Mail className="h-3 w-3" /> Email (optional)
                </label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="For invoices & offers"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <label className="flex items-start gap-2 self-end rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-600">
                <input
                  type="checkbox"
                  checked={marketingOptIn}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                />
                <span>
                  Send me offers & new stock updates on WhatsApp / SMS
                </span>
              </label>
            </div>
          </div>

          {cart.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <ShoppingCart className="h-10 w-10 text-slate-300" />
              <p className="text-xs text-slate-500">
                Your cart is empty. Browse products to add Cases or Pieces.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("home")}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
              >
                Browse Products
              </button>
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
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 text-[9px] font-bold text-slate-400">
                        {item.product.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={cdnImage(item.product.image_url, 120)}
                            alt={item.product.name}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          "No image"
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {item.product.name}
                        </p>
                        <p className="text-[11px] font-medium text-blue-700">
                          {item.modeLabel} · Deducts{" "}
                          {item.qty * item.baseMultiplier} {item.product.unit}
                        </p>
                        {isStaff && (
                          <p className="text-[11px] text-emerald-700">
                            Shopkeeper margin: +{lineMargin.toFixed(2)}
                          </p>
                        )}
                        <p className="mt-1 text-sm font-extrabold text-slate-900">
                          {lineGross.toFixed(2)}
                        </p>
                      </div>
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
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Payment Method
                </h3>
                <span className="text-[10px] font-bold uppercase text-slate-400">
                  Select one
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {paymentOptions.map((o) => {
                  const selected = activeChannel === o.id;
                  const Icon =
                    o.id === "cod"
                      ? Banknote
                      : o.id === "bank"
                        ? Landmark
                        : o.id === "other"
                          ? CreditCard
                          : Smartphone;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setPaymentChannel(o.id)}
                      className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition ${
                        selected
                          ? "border-blue-600 bg-blue-50"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          selected
                            ? "bg-blue-600 text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-extrabold text-slate-900">
                          {o.label}
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          {o.hint}
                        </span>
                      </span>
                      {selected && (
                        <Check className="h-4 w-4 shrink-0 text-blue-600" />
                      )}
                    </button>
                  );
                })}
              </div>

              {!activeChannel && (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                  Please choose how you would like to pay.
                </p>
              )}

              {activeChannel === "cod" && (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-700">
                  Please keep <strong>{finalOrderAmount.toFixed(2)}</strong>{" "}
                  ready when the order is delivered.
                </p>
              )}

              {(activeChannel === "jazzcash" ||
                activeChannel === "easypaisa") && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-700">
                  {(activeChannel === "jazzcash"
                    ? storeSettings.jazzcash_number
                    : storeSettings.easypaisa_number) ? (
                    <p>
                      Send <strong>{finalOrderAmount.toFixed(2)}</strong> to{" "}
                      {activeChannel === "jazzcash" ? "JazzCash" : "Easypaisa"}{" "}
                      <strong className="font-mono">
                        {activeChannel === "jazzcash"
                          ? storeSettings.jazzcash_number
                          : storeSettings.easypaisa_number}
                      </strong>
                      {storeSettings.payment_account_title
                        ? ` (${storeSettings.payment_account_title})`
                        : ""}
                      , then enter the Transaction ID below.
                    </p>
                  ) : (
                    <p>
                      Account details are shared on request.{" "}
                      <a
                        href={askDetailsLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-emerald-700 underline"
                      >
                        Message us on WhatsApp
                      </a>{" "}
                      to get the number, then enter the Transaction ID below.
                    </p>
                  )}
                </div>
              )}

              {activeChannel === "bank" && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-700">
                  {storeSettings.bank_details ? (
                    <p className="whitespace-pre-line">
                      {storeSettings.bank_details}
                    </p>
                  ) : (
                    <p>
                      Bank details are shared on request.{" "}
                      <a
                        href={askDetailsLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-emerald-700 underline"
                      >
                        Message us on WhatsApp
                      </a>{" "}
                      to get them, then enter the reference number below.
                    </p>
                  )}
                </div>
              )}

              {activeChannel === "other" && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-700">
                  {storeSettings.other_payment_details ? (
                    <p className="whitespace-pre-line">
                      {storeSettings.other_payment_details}
                    </p>
                  ) : (
                    <p>
                      Payment details are shared on request.{" "}
                      <a
                        href={askDetailsLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-emerald-700 underline"
                      >
                        Message us on WhatsApp
                      </a>{" "}
                      to get them, then enter the reference number below.
                    </p>
                  )}
                </div>
              )}

              {activeChannel && activeChannel !== "cod" && (
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500">
                    Transaction ID / Reference{!isStaff && " *"}
                  </label>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="e.g. 1234567890"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs"
                  />
                </div>
              )}
            </div>
          )}

          {cart.length > 0 && (
            <div className="sticky bottom-2 z-10 flex items-center justify-between gap-3 rounded-2xl bg-blue-600 p-4 text-white shadow-xl">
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
                disabled={placingOrder || !activeChannel}
                onClick={handlePlaceOrder}
                className="rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-blue-700 shadow-xs hover:bg-blue-50 disabled:opacity-50"
              >
                {placingOrder
                  ? "Confirming..."
                  : !activeChannel
                    ? "Select Payment"
                    : "Confirm Order"}
              </button>
            </div>
          )}
        </div>
          </div>
        </div>
      )}

      {/* TAB: HOME & CATEGORIES */}
      {(activeTab === "home" || activeTab === "categories") && (
        <>
          {/* Circular auto-scrolling Brands and Categories (tap to open that page) */}
          <CircleMarquee title="Brands" items={brandItems} />
          <div id="categories-section" className="scroll-mt-4">
            <CircleMarquee title="Categories" items={categoryItems} />
          </div>

          {/* Promo banner sections with "View all" */}
          {!routeFilter && <PromoSections banners={promoBanners} />}

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900">
                {routeFilter
                  ? routeFilter.value
                  : "Catalog Products"}{" "}
                ({filteredProducts.length})
              </h2>
              {routeFilter && (
                <Link
                  href="/store"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  All products
                </Link>
              )}
              {isStaff && !routeFilter && (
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
              )}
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
                      <div className="flex items-start gap-3">
                        {/* Product image (tap to enlarge) */}
                        {p.image_url ? (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomImage({ url: p.image_url!, name: p.name })
                            }
                            className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                            aria-label={`View ${p.name} image`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={cdnImage(p.image_url, 200)}
                              alt={p.name}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ) : (
                          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-[10px] font-bold text-slate-400">
                            No image
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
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
                          {isStaff && (
                            <p className="text-[11px] font-semibold text-emerald-700">
                              Margin: +{unitMargin.toFixed(2)} per {p.unit}
                            </p>
                          )}
                        </div>

                        <div className="shrink-0 text-right">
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

      {showPromoPopup &&
        promotions.length > 0 &&
        activeTab === "home" &&
        totalCartUnits === 0 && (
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

      {/* Customer login / sign up modal */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center"
          onClick={() => setShowAuthModal(false)}
        >
          <div
            className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Customer {authMode === "signin" ? "Login" : "Sign Up"}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Login to place and track your orders.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                aria-label="Close login"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signin");
                  setAuthError(null);
                }}
                className={`rounded-lg py-1.5 ${
                  authMode === "signin"
                    ? "bg-blue-600 text-white"
                    : "text-slate-600"
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signup");
                  setAuthError(null);
                }}
                className={`rounded-lg py-1.5 ${
                  authMode === "signup"
                    ? "bg-blue-600 text-white"
                    : "text-slate-600"
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-2.5">
              {authMode === "signup" && (
                <>
                  <div>
                    <label className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                      <User className="h-3 w-3" /> Name / Shop Name
                    </label>
                    <input
                      type="text"
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                      <Phone className="h-3 w-3" /> Phone Number
                    </label>
                    <input
                      type="tel"
                      value={authPhone}
                      onChange={(e) => setAuthPhone(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-medium"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <Mail className="h-3 w-3" /> Email
                </label>
                <input
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  autoComplete="email"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-medium"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <Lock className="h-3 w-3" /> Password
                </label>
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  autoComplete={
                    authMode === "signin" ? "current-password" : "new-password"
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-medium"
                />
              </div>

              {authError && (
                <p className="rounded-lg bg-rose-50 px-2.5 py-2 text-[11px] font-semibold text-rose-700">
                  {authError}
                </p>
              )}
              {authNotice && (
                <p className="rounded-lg bg-emerald-50 px-2.5 py-2 text-[11px] font-semibold text-emerald-800">
                  {authNotice}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-xl bg-blue-600 py-2.5 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {authBusy
                  ? "Please wait..."
                  : authMode === "signin"
                    ? "Login"
                    : "Create Account"}
              </button>
            </form>

            <p className="border-t border-slate-100 pt-2 text-center text-[10px] text-slate-500">
              Staff, owner & admin: please use the staff login page link.
            </p>
          </div>
        </div>
      )}

      {/* Image zoom overlay */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setZoomImage(null)}
        >
          <div
            className="relative w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomImage(null)}
              className="absolute -top-3 -right-3 z-10 rounded-full bg-white p-1.5 text-slate-900 shadow-lg"
              aria-label="Close image"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={cdnImage(zoomImage.url, 900, "limit")}
              alt={zoomImage.name}
              className="max-h-[80vh] w-full rounded-2xl bg-white object-contain"
            />
            <p className="mt-2 text-center text-xs font-bold text-white">
              {zoomImage.name}
            </p>
          </div>
        </div>
      )}

      {/* Floating cart bar */}
      {totalCartUnits > 0 && activeTab !== "cart" && (
        <div className="fixed inset-x-3 bottom-14 z-30 mx-auto max-w-2xl">
          <button
            type="button"
            onClick={() => setActiveTab("cart")}
            className="flex w-full items-center justify-between gap-2 rounded-2xl bg-blue-600 px-4 py-3 text-white shadow-xl hover:bg-blue-700"
          >
            <span className="flex items-center gap-2 text-xs font-bold">
              <ShoppingCart className="h-4 w-4" />
              {totalCartUnits} unit{totalCartUnits === 1 ? "" : "s"}
            </span>
            <span className="text-sm font-extrabold">
              {finalOrderAmount.toFixed(2)}
            </span>
            <span className="flex items-center gap-1 text-xs font-extrabold">
              View Cart <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white shadow-lg">
        <div className="mx-auto grid max-w-2xl grid-cols-4">
          <Link
            href="/store"
            onClick={() => {
              setActiveTab("home");
              setSearch("");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className={`flex flex-col items-center py-2.5 text-[11px] font-bold ${
              activeTab === "home" && !routeFilter
                ? "text-blue-600"
                : "text-slate-500"
            }`}
          >
            <span>Home</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setActiveTab("categories");
              setTimeout(() => {
                document
                  .getElementById("categories-section")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }, 60);
            }}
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