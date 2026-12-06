// File: app/page.tsx
import React, { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import StorefrontPage from "./store/page";
import {
  Store,
  ShoppingCart,
  Truck,
  Sparkles,
  TrendingUp,
  Package,
  Wallet,
} from "lucide-react";

const BRAND_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Xaifi ERP";

const STAFF_ROLES = new Set([
  "admin",
  "owner",
  "manager",
  "staff",
  "cashier",
  "order_booker",
  "rider",
]);

interface SaleMetricRow {
  total: number;
  discount: number | null;
  paid_amount: number | null;
  transaction_type: "sale" | "sale_return";
  created_at: string;
}

interface PurchaseMetricRow {
  total: number;
  paid_amount: number | null;
  transaction_type: "purchase" | "purchase_return";
  created_at: string;
}

interface ProductMetricRow {
  cost_price: number;
  qty_on_hand: number;
  min_stock_alert: number;
  expiry_date: string | null;
}

interface ExpenseMetricRow {
  amount: number;
  expense_date: string;
}

interface SalaryMetricRow {
  net_paid: number;
  paid_date: string;
}

async function DashboardOverviewGrid() {
  await connection();
  const supabase = await createClient();

  const [salesRes, purchasesRes, productsRes, expensesRes, salariesRes] =
    await Promise.all([
      supabase
        .from("sales")
        .select("total, discount, paid_amount, transaction_type, created_at")
        .order("created_at", { ascending: true }),
      supabase
        .from("purchases")
        .select("total, paid_amount, transaction_type, created_at"),
      supabase
        .from("products")
        .select("cost_price, qty_on_hand, min_stock_alert, expiry_date"),
      supabase.from("expenses").select("amount, expense_date"),
      supabase.from("salary_slips").select("net_paid, paid_date"),
    ]);

  const sales = (salesRes.data as SaleMetricRow[]) ?? [];
  const purchases = (purchasesRes.data as PurchaseMetricRow[]) ?? [];
  const products = (productsRes.data as ProductMetricRow[]) ?? [];
  const expenses = (expensesRes.data as ExpenseMetricRow[]) ?? [];
  const salaries = (salariesRes.data as SalaryMetricRow[]) ?? [];

  // Sales & Returns
  const grossSales = sales
    .filter((s) => s.transaction_type === "sale")
    .reduce((sum, s) => sum + Number(s.total || 0), 0);

  const salesReturns = sales
    .filter((s) => s.transaction_type === "sale_return")
    .reduce((sum, s) => sum + Number(s.total || 0), 0);

  const totalDiscounts = sales
    .filter((s) => s.transaction_type === "sale")
    .reduce((sum, s) => sum + Number(s.discount || 0), 0);

  const netSales = grossSales - salesReturns - totalDiscounts;

  // Purchases & Returns
  const grossPurchases = purchases
    .filter((p) => p.transaction_type === "purchase")
    .reduce((sum, p) => sum + Number(p.total || 0), 0);

  const purchaseReturns = purchases
    .filter((p) => p.transaction_type === "purchase_return")
    .reduce((sum, p) => sum + Number(p.total || 0), 0);

  const netPurchases = grossPurchases - purchaseReturns;

  // Inventory, Low Stock & Near Expiry
  const inventoryValue = products.reduce(
    (sum, p) =>
      sum + Math.max(0, Number(p.qty_on_hand || 0)) * Number(p.cost_price || 0),
    0
  );

  const lowStockItems = products.filter(
    (p) => Number(p.qty_on_hand || 0) <= Number(p.min_stock_alert || 0)
  );
  const lowStockValue = lowStockItems.reduce(
    (sum, p) =>
      sum + Math.max(0, Number(p.qty_on_hand || 0)) * Number(p.cost_price || 0),
    0
  );

  const now = new Date();
  const thirtyDaysLater = new Date(now);
  thirtyDaysLater.setDate(now.getDate() + 30);

  const nearExpiryItems = products.filter((p) => {
    if (!p.expiry_date) return false;
    const exp = new Date(p.expiry_date);
    return exp <= thirtyDaysLater;
  });
  const nearExpiryValue = nearExpiryItems.reduce(
    (sum, p) =>
      sum + Math.max(0, Number(p.qty_on_hand || 0)) * Number(p.cost_price || 0),
    0
  );

  // Expenses, Cash In & Cash Out
  const totalExpenses =
    expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0) +
    salaries.reduce((sum, sl) => sum + Number(sl.net_paid || 0), 0);

  const cashIn = sales
    .filter((s) => s.transaction_type === "sale")
    .reduce((sum, s) => sum + Number(s.paid_amount || 0), 0);

  const cashOut =
    purchases
      .filter((p) => p.transaction_type === "purchase")
      .reduce((sum, p) => sum + Number(p.paid_amount || 0), 0) + totalExpenses;

  // Day-wise Sales: Today, Previous Sale, Start Sale of Day, Closing Sale of Day
  const todayStr = now.toISOString().slice(0, 10);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().slice(0, 10);

  const todaySalesList = sales.filter(
    (s) =>
      s.transaction_type === "sale" && s.created_at.slice(0, 10) === todayStr
  );
  const yesterdaySalesTotal = sales
    .filter(
      (s) =>
        s.transaction_type === "sale" &&
        s.created_at.slice(0, 10) === yesterdayStr
    )
    .reduce((sum, s) => sum + Number(s.total || 0), 0);

  const todaySaleTotal = todaySalesList.reduce(
    (sum, s) => sum + Number(s.total || 0),
    0
  );
  const startSaleOfDay =
    todaySalesList.length > 0 ? Number(todaySalesList[0].total || 0) : 0;
  const closingSaleOfDay =
    todaySalesList.length > 0
      ? Number(todaySalesList[todaySalesList.length - 1].total || 0)
      : 0;
  const previousSale =
    todaySalesList.length > 1
      ? Number(todaySalesList[todaySalesList.length - 2].total || 0)
      : yesterdaySalesTotal;

  const daySalesCards = [
    {
      label: "Today's Sale",
      value: todaySaleTotal.toFixed(2),
      sub: `${todaySalesList.length} sale(s) today`,
      valueTone: "text-emerald-700",
      borderTone:
        "border-emerald-200 bg-gradient-to-br from-emerald-50/70 to-white",
    },
    {
      label: "Previous Sale",
      value: previousSale.toFixed(2),
      sub:
        todaySalesList.length > 1
          ? "Prior sale today"
          : "Previous day's sales",
      valueTone: "text-indigo-900",
      borderTone:
        "border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-white",
    },
    {
      label: "Start Sale of the Day",
      value: startSaleOfDay.toFixed(2),
      sub: "First sale recorded today",
      valueTone: "text-cyan-800",
      borderTone: "border-cyan-200 bg-gradient-to-br from-cyan-50/70 to-white",
    },
    {
      label: "Closing Sale of the Day",
      value: closingSaleOfDay.toFixed(2),
      sub: "Latest sale recorded today",
      valueTone: "text-slate-900",
      borderTone: "border-slate-200 bg-white",
    },
  ];

  const kpiCards = [
    {
      label: "Gross Sales",
      value: grossSales.toFixed(2),
      sub: "Total POS & storefront invoices",
      tone: "text-indigo-900",
      accent: "border-l-4 border-l-indigo-600",
    },
    {
      label: "Sales Returns",
      value: salesReturns.toFixed(2),
      sub: "Restocked returns",
      tone: "text-amber-700",
      accent: "border-l-4 border-l-amber-500",
    },
    {
      label: "Discounts Given",
      value: totalDiscounts.toFixed(2),
      sub: "Invoice & promo discounts",
      tone: "text-cyan-800",
      accent: "border-l-4 border-l-cyan-500",
    },
    {
      label: "Net Sales",
      value: netSales.toFixed(2),
      sub: "Sales − Returns − Disc",
      tone: "text-emerald-700",
      accent: "border-l-4 border-l-emerald-600",
    },
    {
      label: "Purchases",
      value: grossPurchases.toFixed(2),
      sub: "Supplier stock bills",
      tone: "text-slate-900",
      accent: "border-l-4 border-l-slate-700",
    },
    {
      label: "Purchase Returns",
      value: purchaseReturns.toFixed(2),
      sub: "Returned to supplier",
      tone: "text-amber-700",
      accent: "border-l-4 border-l-amber-500",
    },
    {
      label: "Net Purchases",
      value: netPurchases.toFixed(2),
      sub: "Purchases − Returns",
      tone: "text-indigo-700",
      accent: "border-l-4 border-l-indigo-500",
    },
    {
      label: "Inventory Stock Value",
      value: inventoryValue.toFixed(2),
      sub: `${products.length} catalog items`,
      tone: "text-slate-900",
      accent: "border-l-4 border-l-cyan-600",
    },
    {
      label: "Low Stock",
      value: lowStockValue.toFixed(2),
      sub: `${lowStockItems.length} item(s) at/below alert`,
      tone: "text-amber-700",
      accent: "border-l-4 border-l-amber-500",
    },
    {
      label: "Near Expiry (30d)",
      value: nearExpiryValue.toFixed(2),
      sub: `${nearExpiryItems.length} item(s) expiring soon`,
      tone: "text-rose-700",
      accent: "border-l-4 border-l-rose-500",
    },
    {
      label: "Expenses",
      value: totalExpenses.toFixed(2),
      sub: "Operating & payroll",
      tone: "text-rose-700",
      accent: "border-l-4 border-l-rose-500",
    },
    {
      label: "Cash In",
      value: cashIn.toFixed(2),
      sub: "Collected from sales",
      tone: "text-emerald-700",
      accent: "border-l-4 border-l-emerald-600",
    },
    {
      label: "Cash Out",
      value: cashOut.toFixed(2),
      sub: "Purchases + Expenses",
      tone: "text-rose-700",
      accent: "border-l-4 border-l-rose-600",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Daily Sales Session Strip */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-indigo-900">
            <TrendingUp className="h-4 w-4 text-indigo-600" />
            <span>Daily Sales Session ({todayStr})</span>
          </h2>
          <Link
            href="/sales"
            className="text-xs font-bold text-indigo-600 hover:underline"
          >
            View Sales Log →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {daySalesCards.map((card) => (
            <div
              key={card.label}
              className={`rounded-2xl border p-4 shadow-2xs ${card.borderTone}`}
            >
              <p className="text-xs font-semibold uppercase text-slate-600">
                {card.label}
              </p>
              <p className={`mt-1.5 text-2xl font-extrabold ${card.valueTone}`}>
                {card.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Full Operations, Inventory & Cash Grid */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-indigo-900">
            <Wallet className="h-4 w-4 text-cyan-600" />
            <span>Operations, Stock & Cash Summary</span>
          </h2>
          <Link
            href="/reports"
            className="text-xs font-bold text-cyan-700 hover:underline"
          >
            Financial Reports →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {kpiCards.map((card) => (
            <div
              key={card.label}
              className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs ${card.accent}`}
            >
              <p className="text-xs font-semibold uppercase text-slate-500">
                {card.label}
              </p>
              <p className={`mt-1.5 text-xl font-extrabold ${card.tone}`}>
                {card.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, idx) => (
        <div
          key={idx}
          className="h-28 animate-pulse rounded-2xl border border-indigo-100 bg-white p-4"
        />
      ))}
    </div>
  );
}

function StaffDashboardContent() {
  return (
    <div className="space-y-6">
      {/* Branded Hero Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-indigo-950 via-indigo-900 to-cyan-900 p-5 text-white shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-cyan-400/20 px-2.5 py-0.5 text-[11px] font-bold text-cyan-200">
            <Sparkles className="h-3 w-3" />
            {BRAND_NAME} · Powered by Xaifi Digital Marketing Agency
          </span>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white">
            Command Dashboard
          </h1>
          <p className="mt-0.5 text-xs text-indigo-100/90 sm:text-sm">
            Live daily shift sales, stock health, expenses, cash flow &
            multi-channel ordering
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/store"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/40 bg-cyan-500/20 px-3.5 py-2.5 text-xs font-bold text-cyan-100 transition hover:bg-cyan-500/30"
          >
            <Store className="h-4 w-4" />
            <span>Storefront</span>
          </Link>
          <Link
            href="/purchases"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
          >
            <Truck className="h-4 w-4" />
            <span>+ Purchase</span>
          </Link>
          <Link
            href="/pos"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-xs transition hover:bg-emerald-400"
          >
            <ShoppingCart className="h-4 w-4" />
            <span>New POS Sale</span>
          </Link>
        </div>
      </div>

      {/* Branded Quick Module Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Link
          href="/pos"
          className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs font-bold text-indigo-950 hover:bg-indigo-100/80"
        >
          <span>Counter POS</span>
          <ShoppingCart className="h-4 w-4 text-indigo-600" />
        </Link>
        <Link
          href="/store"
          className="flex items-center justify-between rounded-xl border border-cyan-200 bg-cyan-50/70 px-3.5 py-2.5 text-xs font-bold text-cyan-950 hover:bg-cyan-100/80"
        >
          <span>B2B Storefront</span>
          <Store className="h-4 w-4 text-cyan-700" />
        </Link>
        <Link
          href="/inventory"
          className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-bold text-emerald-950 hover:bg-emerald-100/80"
        >
          <span>Inventory Stock</span>
          <Package className="h-4 w-4 text-emerald-700" />
        </Link>
        <Link
          href="/store/manage"
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
        >
          <span>Promos & Categories</span>
          <Sparkles className="h-4 w-4 text-indigo-600" />
        </Link>
      </div>

      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardOverviewGrid />
      </Suspense>
    </div>
  );
}

function HomeFallback() {
  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <div className="h-44 animate-pulse rounded-3xl border border-slate-200/80 bg-gradient-to-r from-slate-100 via-slate-50 to-slate-100" />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="h-9 w-24 shrink-0 animate-pulse rounded-full bg-slate-200/70"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={idx}
            className="h-64 animate-pulse rounded-2xl border border-slate-200/70 bg-white p-4"
          />
        ))}
      </div>
    </div>
  );
}

async function ResolvedHome() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return <StorefrontPage />;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .or(
      `id.eq.${user.id},email.ilike.${user.email ?? "unknown@example.com"}`
    )
    .maybeSingle();

  const role = (profile?.role || "customer").toLowerCase();

  if (STAFF_ROLES.has(role)) {
    return <StaffDashboardContent />;
  }

  return <StorefrontPage />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <ResolvedHome />
    </Suspense>
  );
}