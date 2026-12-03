"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Printer,
  Download,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
} from "lucide-react";

type TabKey = "overview" | "sopl" | "sofp" | "audit";

interface SaleRow {
  id: string;
  invoice_no: string;
  total: number;
  paid_amount: number;
  payment_method: string;
  created_at: string;
}

interface SaleItemRow {
  qty: number;
  unit_cost: number;
  line_total: number;
}

interface PurchaseRow {
  id: string;
  bill_no: string;
  total: number;
  paid_amount: number;
  created_at: string;
}

interface ExpenseRow {
  id: string;
  category: string;
  amount: number;
  expense_date: string;
  notes: string | null;
}

interface SalaryRow {
  id: string;
  salary_month: string;
  net_paid: number;
  paid_date: string;
}

interface ProductRow {
  id: string;
  name: string;
  sku: string | null;
  cost_price: number;
  qty_on_hand: number;
  min_stock_alert: number;
  expiry_date: string | null;
}

interface PartyRow {
  id: string;
  name: string;
  party_type: "customer" | "supplier";
  current_balance: number;
}

export default function ReportsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [fromDate, setFromDate] = useState<string>("2026-12-01");
  const [toDate, setToDate] = useState<string>("2026-12-31");

  useEffect(() => {
    const now = new Date();
    const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    setFromDate(firstOfMonth.toISOString().slice(0, 10));
    setToDate(now.toISOString().slice(0, 10));
  }, []);

  const [loading, setLoading] = useState(true);
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [saleItems, setSaleItems] = useState<SaleItemRow[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [salaries, setSalaries] = useState<SalaryRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [parties, setParties] = useState<PartyRow[]>([]);

  useEffect(() => {
    async function loadFinancialData() {
      setLoading(true);
      const [
        salesRes,
        saleItemsRes,
        purchasesRes,
        expensesRes,
        salariesRes,
        productsRes,
        partiesRes,
      ] = await Promise.all([
        supabase
          .from("sales")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from("sale_items").select("qty, unit_cost, line_total"),
        supabase
          .from("purchases")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("expenses")
          .select("*")
          .order("expense_date", { ascending: false }),
        supabase
          .from("salary_slips")
          .select("*")
          .order("paid_date", { ascending: false }),
        supabase.from("products").select("*"),
        supabase.from("parties").select("*"),
      ]);

      setSales((salesRes.data as SaleRow[]) ?? []);
      setSaleItems((saleItemsRes.data as SaleItemRow[]) ?? []);
      setPurchases((purchasesRes.data as PurchaseRow[]) ?? []);
      setExpenses((expensesRes.data as ExpenseRow[]) ?? []);
      setSalaries((salariesRes.data as SalaryRow[]) ?? []);
      setProducts((productsRes.data as ProductRow[]) ?? []);
      setParties((partiesRes.data as PartyRow[]) ?? []);
      setLoading(false);
    }

    loadFinancialData();
  }, [supabase]);

  const inRange = (isoOrDate: string) => {
    const day = isoOrDate.slice(0, 10);
    return day >= fromDate && day <= toDate;
  };

  const filteredSales = useMemo(
    () => sales.filter((s) => inRange(s.created_at)),
    [sales, fromDate, toDate]
  );

  const filteredPurchases = useMemo(
    () => purchases.filter((p) => inRange(p.created_at)),
    [purchases, fromDate, toDate]
  );

  const filteredExpenses = useMemo(
    () => expenses.filter((e) => inRange(e.expense_date)),
    [expenses, fromDate, toDate]
  );

  const filteredSalaries = useMemo(
    () => salaries.filter((s) => inRange(s.paid_date)),
    [salaries, fromDate, toDate]
  );

  // SOPL Calculations
  const revenue = useMemo(
    () => filteredSales.reduce((acc, r) => acc + Number(r.total || 0), 0),
    [filteredSales]
  );

  const totalPurchases = useMemo(
    () => filteredPurchases.reduce((acc, r) => acc + Number(r.total || 0), 0),
    [filteredPurchases]
  );

  const cogs = useMemo(
    () =>
      saleItems.reduce(
        (acc, item) =>
          acc + Number(item.qty || 0) * Number(item.unit_cost || 0),
        0
      ),
    [saleItems]
  );

  const grossProfit = revenue - cogs;

  const operatingExpenses = useMemo(
    () => filteredExpenses.reduce((acc, r) => acc + Number(r.amount || 0), 0),
    [filteredExpenses]
  );

  const salaryExpense = useMemo(
    () => filteredSalaries.reduce((acc, r) => acc + Number(r.net_paid || 0), 0),
    [filteredSalaries]
  );

  const totalOpEx = operatingExpenses + salaryExpense;
  const netProfit = grossProfit - totalOpEx;

  // SOFP (Balance Sheet) Calculations
  const inventoryValue = useMemo(
    () =>
      products.reduce(
        (acc, p) =>
          acc +
          Math.max(0, Number(p.qty_on_hand || 0)) * Number(p.cost_price || 0),
        0
      ),
    [products]
  );

  const tradeReceivables = useMemo(
    () =>
      parties
        .filter((p) => p.party_type === "customer")
        .reduce(
          (acc, p) => acc + Math.max(0, Number(p.current_balance || 0)),
          0
        ),
    [parties]
  );

  const cashAndBank = useMemo(() => {
    const cashIn = sales.reduce(
      (acc, s) => acc + Number(s.paid_amount || 0),
      0
    );
    const cashOutPurchases = purchases.reduce(
      (acc, p) => acc + Number(p.paid_amount || 0),
      0
    );
    const cashOutExp = expenses.reduce(
      (acc, e) => acc + Number(e.amount || 0),
      0
    );
    const cashOutSal = salaries.reduce(
      (acc, s) => acc + Number(s.net_paid || 0),
      0
    );
    return cashIn - cashOutPurchases - cashOutExp - cashOutSal;
  }, [sales, purchases, expenses, salaries]);

  const totalAssets =
    Math.max(0, cashAndBank) + inventoryValue + tradeReceivables;

  const tradePayables = useMemo(
    () =>
      parties
        .filter((p) => p.party_type === "supplier")
        .reduce(
          (acc, p) => acc + Math.max(0, Number(p.current_balance || 0)),
          0
        ),
    [parties]
  );

  const totalLiabilities = tradePayables;
  const equityAndRetained = totalAssets - totalLiabilities;

  // Audit Checks
  const auditFindings = useMemo(() => {
    const findings: { ok: boolean; label: string; detail: string }[] = [];

    const negativeStock = products.filter((p) => Number(p.qty_on_hand) < 0);
    findings.push({
      ok: negativeStock.length === 0,
      label: "Negative Stock Check",
      detail:
        negativeStock.length === 0
          ? "No products have negative quantity on hand."
          : `${negativeStock.length} product(s) have negative stock: ${negativeStock
              .map((p) => p.name)
              .join(", ")}`,
    });

    const lowStock = products.filter(
      (p) => Number(p.qty_on_hand) <= Number(p.min_stock_alert)
    );
    findings.push({
      ok: lowStock.length === 0,
      label: "Reorder Threshold Audit",
      detail:
        lowStock.length === 0
          ? "All inventory items are above minimum stock alert."
          : `${lowStock.length} item(s) are at or below minimum stock threshold.`,
    });

    const unpaidSales = filteredSales.filter(
      (s) => Number(s.total) > Number(s.paid_amount)
    );
    findings.push({
      ok: true,
      label: "Credit & Partial Invoices",
      detail: `${unpaidSales.length} invoice(s) in selected period have an unpaid/partial balance.`,
    });

    const missingCost = products.filter((p) => Number(p.cost_price) <= 0);
    findings.push({
      ok: missingCost.length === 0,
      label: "COGS / Cost Price Completeness",
      detail:
        missingCost.length === 0
          ? "Every product has a valid unit cost price."
          : `${missingCost.length} product(s) have cost price <= 0, which may understate COGS.`,
    });

    return findings;
  }, [products, filteredSales]);

  const exportCsv = () => {
    const rows = [
      ["Metric", "Value"],
      ["Period From", fromDate],
      ["Period To", toDate],
      ["Sales Revenue", revenue.toFixed(2)],
      ["Purchases", totalPurchases.toFixed(2)],
      ["COGS", cogs.toFixed(2)],
      ["Gross Profit", grossProfit.toFixed(2)],
      ["Operating Expenses", operatingExpenses.toFixed(2)],
      ["Salaries Paid", salaryExpense.toFixed(2)],
      ["Net Profit / (Loss)", netProfit.toFixed(2)],
      ["Inventory Valuation (SOFP)", inventoryValue.toFixed(2)],
      ["Trade Receivables (SOFP)", tradeReceivables.toFixed(2)],
      ["Trade Payables (SOFP)", tradePayables.toFixed(2)],
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `xaifi-erp-financial-report-${fromDate}-to-${toDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const tabs: { key: TabKey; label: string }[] = [
    { key: "overview", label: "Sales, Purchases & Expenses" },
    { key: "sopl", label: "Profit & SOPL" },
    { key: "sofp", label: "SOFP (Balance Sheet)" },
    { key: "audit", label: "Audit Report" },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <FileSpreadsheet className="h-6 w-6 text-slate-700" />
            Financial & Audit Reports
          </h1>
          <p className="text-sm text-slate-500">
            Sales, Purchases, Expenses, Profits, SOPL, SOFP & Audit Trail
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Date Range Filter */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <div>
          <label className="block text-xs font-medium text-slate-500">
            From Date
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500">
            To Date
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* Mobile-Scrollable Sub-Navigation Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 print:hidden">
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`shrink-0 rounded-xl px-4 py-2 text-sm font-medium transition ${
                active
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading financial records...
        </div>
      ) : (
        <>
          {/* TAB 1: SALES, PURCHASES & EXPENSES */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium uppercase text-slate-500">
                    Sales ({filteredSales.length})
                  </p>
                  <p className="mt-2 text-2xl font-bold text-emerald-600">
                    {revenue.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium uppercase text-slate-500">
                    Purchases ({filteredPurchases.length})
                  </p>
                  <p className="mt-2 text-2xl font-bold text-blue-600">
                    {totalPurchases.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium uppercase text-slate-500">
                    Expenses ({filteredExpenses.length})
                  </p>
                  <p className="mt-2 text-2xl font-bold text-amber-600">
                    {operatingExpenses.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium uppercase text-slate-500">
                    Salaries ({filteredSalaries.length})
                  </p>
                  <p className="mt-2 text-2xl font-bold text-rose-600">
                    {salaryExpense.toFixed(2)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-semibold text-slate-900">
                    Sales Records ({filteredSales.length})
                  </h2>
                  <div className="mt-3 divide-y divide-slate-100">
                    {filteredSales.length === 0 ? (
                      <p className="py-4 text-sm text-slate-400">
                        No sales in this date range.
                      </p>
                    ) : (
                      filteredSales.slice(0, 10).map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between py-2.5 text-sm"
                        >
                          <div>
                            <p className="font-medium text-slate-800">
                              {s.invoice_no}
                            </p>
                            <p className="text-xs text-slate-500">
                              {s.created_at.slice(0, 10)} · {s.payment_method}
                            </p>
                          </div>
                          <span className="font-semibold text-emerald-700">
                            {Number(s.total).toFixed(2)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-semibold text-slate-900">
                    Expense Records ({filteredExpenses.length})
                  </h2>
                  <div className="mt-3 divide-y divide-slate-100">
                    {filteredExpenses.length === 0 ? (
                      <p className="py-4 text-sm text-slate-400">
                        No expenses in this date range.
                      </p>
                    ) : (
                      filteredExpenses.slice(0, 10).map((e) => (
                        <div
                          key={e.id}
                          className="flex items-center justify-between py-2.5 text-sm"
                        >
                          <div>
                            <p className="font-medium text-slate-800">
                              {e.category}
                            </p>
                            <p className="text-xs text-slate-500">
                              {e.expense_date}
                              {e.notes ? ` · ${e.notes}` : ""}
                            </p>
                          </div>
                          <span className="font-semibold text-rose-700">
                            {Number(e.amount).toFixed(2)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PROFIT & SOPL */}
          {activeTab === "sopl" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="border-b border-slate-200 pb-4">
                <h2 className="text-lg font-bold text-slate-900">
                  Statement of Profit or Loss (SOPL)
                </h2>
                <p className="text-xs text-slate-500">
                  Period: {fromDate} to {toDate}
                </p>
              </div>

              <div className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between py-1.5">
                  <span className="font-medium text-slate-700">
                    Revenue (Gross Sales)
                  </span>
                  <span className="font-semibold text-slate-900">
                    {revenue.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 text-slate-600">
                  <span>Less: Cost of Goods Sold (COGS)</span>
                  <span>({cogs.toFixed(2)})</span>
                </div>
                <div className="flex justify-between border-y border-slate-200 bg-slate-50 px-3 py-2.5 font-semibold text-slate-900">
                  <span>Gross Profit</span>
                  <span
                    className={
                      grossProfit >= 0 ? "text-emerald-700" : "text-rose-700"
                    }
                  >
                    {grossProfit.toFixed(2)}
                  </span>
                </div>

                <div className="pt-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Operating Expenses
                </div>
                <div className="flex justify-between py-1 text-slate-600">
                  <span>General & Administrative Expenses</span>
                  <span>({operatingExpenses.toFixed(2)})</span>
                </div>
                <div className="flex justify-between py-1 text-slate-600">
                  <span>Staff Salaries & Payroll</span>
                  <span>({salaryExpense.toFixed(2)})</span>
                </div>
                <div className="flex justify-between py-1.5 font-medium text-slate-700">
                  <span>Total Operating Expenses</span>
                  <span>({totalOpEx.toFixed(2)})</span>
                </div>

                <div className="flex justify-between border-t-2 border-slate-900 pt-3 text-base font-bold">
                  <span>Net {netProfit >= 0 ? "Profit" : "Loss"}</span>
                  <span
                    className={
                      netProfit >= 0 ? "text-emerald-700" : "text-rose-700"
                    }
                  >
                    {netProfit.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SOFP (STATEMENT OF FINANCIAL POSITION) */}
          {activeTab === "sofp" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                <h2 className="border-b border-slate-200 pb-3 text-lg font-bold text-slate-900">
                  Assets (SOFP)
                </h2>
                <div className="mt-4 space-y-2.5 text-sm">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-600">Cash & Bank (Net Flow)</span>
                    <span className="font-medium text-slate-900">
                      {Math.max(0, cashAndBank).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-600">
                      Inventory Stock Valuation
                    </span>
                    <span className="font-medium text-slate-900">
                      {inventoryValue.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-600">
                      Trade Receivables (Debtors)
                    </span>
                    <span className="font-medium text-slate-900">
                      {tradeReceivables.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t-2 border-slate-900 pt-3 text-base font-bold text-slate-900">
                    <span>Total Assets</span>
                    <span>{totalAssets.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                <h2 className="border-b border-slate-200 pb-3 text-lg font-bold text-slate-900">
                  Liabilities & Equity (SOFP)
                </h2>
                <div className="mt-4 space-y-2.5 text-sm">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-600">
                      Trade Payables (Creditors)
                    </span>
                    <span className="font-medium text-slate-900">
                      {tradePayables.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 font-medium text-slate-800">
                    <span>Total Liabilities</span>
                    <span>{totalLiabilities.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-1 text-slate-600">
                    <span>Capital & Retained Earnings</span>
                    <span className="font-medium text-slate-900">
                      {equityAndRetained.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t-2 border-slate-900 pt-3 text-base font-bold text-slate-900">
                    <span>Total Liabilities & Equity</span>
                    <span>
                      {(totalLiabilities + equityAndRetained).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: AUDIT REPORT */}
          {activeTab === "audit" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="border-b border-slate-200 pb-4">
                <h2 className="text-lg font-bold text-slate-900">
                  System & Financial Audit Report
                </h2>
                <p className="text-xs text-slate-500">
                  Automated checks on stock integrity, pricing, and receivables
                </p>
              </div>
              <div className="mt-4 space-y-3">
                {auditFindings.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5"
                  >
                    {item.ok ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    )}
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {item.label}
                      </p>
                      <p className="text-xs text-slate-600">{item.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}