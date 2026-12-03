import React, { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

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
  const thirtyDaysLater = new Date();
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

  const kpiCards = [
    {
      label: "Gross Sales",
      value: grossSales.toFixed(2),
      sub: "Total POS invoices",
      tone: "text-slate-900",
    },
    {
      label: "Sales Returns",
      value: salesReturns.toFixed(2),
      sub: "Restocked returns",
      tone: "text-amber-700",
    },
    {
      label: "Discounts Given",
      value: totalDiscounts.toFixed(2),
      sub: "Invoice discounts",
      tone: "text-slate-700",
    },
    {
      label: "Net Sales",
      value: netSales.toFixed(2),
      sub: "Sales − Returns − Disc",
      tone: "text-emerald-700",
    },
    {
      label: "Purchases",
      value: grossPurchases.toFixed(2),
      sub: "Supplier stock bills",
      tone: "text-slate-900",
    },
    {
      label: "Purchase Returns",
      value: purchaseReturns.toFixed(2),
      sub: "Returned to supplier",
      tone: "text-amber-700",
    },
    {
      label: "Net Purchases",
      value: netPurchases.toFixed(2),
      sub: "Purchases − Returns",
      tone: "text-blue-700",
    },
    {
      label: "Inventory Stock Value",
      value: inventoryValue.toFixed(2),
      sub: `${products.length} catalog items`,
      tone: "text-slate-900",
    },
    {
      label: "Low Stock",
      value: lowStockValue.toFixed(2),
      sub: `${lowStockItems.length} item(s) at/below alert`,
      tone: "text-amber-700",
    },
    {
      label: "Near Expiry (30d)",
      value: nearExpiryValue.toFixed(2),
      sub: `${nearExpiryItems.length} item(s) expiring soon`,
      tone: "text-rose-700",
    },
    {
      label: "Expenses",
      value: totalExpenses.toFixed(2),
      sub: "Operating & payroll",
      tone: "text-rose-700",
    },
    {
      label: "Cash In",
      value: cashIn.toFixed(2),
      sub: "Collected from sales",
      tone: "text-emerald-700",
    },
    {
      label: "Cash Out",
      value: cashOut.toFixed(2),
      sub: "Purchases + Expenses",
      tone: "text-rose-700",
    },
  ];

  const daySalesCards = [
    {
      label: "Today's Sale",
      value: todaySaleTotal.toFixed(2),
      sub: `${todaySalesList.length} sale(s) today`,
      tone: "text-emerald-700",
    },
    {
      label: "Previous Sale",
      value: previousSale.toFixed(2),
      sub:
        todaySalesList.length > 1
          ? "Prior sale today"
          : "Previous day's sales",
      tone: "text-slate-900",
    },
    {
      label: "Start Sale of the Day",
      value: startSaleOfDay.toFixed(2),
      sub: "First sale recorded today",
      tone: "text-blue-700",
    },
    {
      label: "Closing Sale of the Day",
      value: closingSaleOfDay.toFixed(2),
      sub: "Latest sale recorded today",
      tone: "text-slate-900",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Daily Sales Session Strip */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
            Daily Sales Session ({todayStr})
          </h2>
          <Link
            href="/sales"
            className="text-xs font-semibold text-slate-700 hover:underline"
          >
            View Sales Log →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {daySalesCards.map((card) => (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <p className="text-xs font-semibold uppercase text-slate-500">
                {card.label}
              </p>
              <p className={`mt-1.5 text-2xl font-bold ${card.tone}`}>
                {card.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Full Operations, Inventory & Cash Grid */}
      <div className="space-y-2.5">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
          Operations, Stock & Cash Summary
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {kpiCards.map((card) => (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <p className="text-xs font-semibold uppercase text-slate-500">
                {card.label}
              </p>
              <p className={`mt-1.5 text-xl font-bold ${card.tone}`}>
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
          className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-4"
        />
      ))}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Sales, returns, purchases, stock alerts, expenses, cash flow & daily shift sales
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/purchases"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            + Purchase Bill
          </Link>
          <Link
            href="/pos"
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            New POS Sale
          </Link>
        </div>
      </div>

      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardOverviewGrid />
      </Suspense>
    </div>
  );
}