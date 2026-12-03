"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  Search,
  RotateCcw,
  Pencil,
  Trash2,
  Plus,
  X,
  Phone,
  User,
  ShieldCheck,
  Clock,
} from "lucide-react";

interface SaleItemDetail {
  id: string;
  product_id: string;
  qty: number;
  unit_cost: number;
  unit_price: number;
  line_total: number;
  products?: { name: string; unit: string } | null;
}

interface SaleRecord {
  id: string;
  invoice_no: string;
  customer_name: string;
  customer_phone: string | null;
  operator_name: string;
  transaction_type: "sale" | "sale_return";
  subtotal: number;
  discount: number;
  total: number;
  paid_amount: number;
  payment_method: string;
  notes: string | null;
  created_at: string;
  sale_items: SaleItemDetail[];
}

export default function SalesHistoryPage() {
  const supabase = useMemo(() => createClient(), []);
  const [records, setRecords] = useState<SaleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "sale" | "sale_return">(
    "all"
  );

  // Edit modal state
  const [editing, setEditing] = useState<SaleRecord | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadSales = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("sales")
      .select(
        `
        *,
        sale_items (
          id,
          product_id,
          qty,
          unit_cost,
          unit_price,
          line_total,
          products ( name, unit )
        )
      `
      )
      .order("created_at", { ascending: false });

    setRecords((data as unknown as SaleRecord[]) ?? []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (typeFilter !== "all" && r.transaction_type !== typeFilter)
        return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          r.invoice_no.toLowerCase().includes(q) ||
          r.customer_name.toLowerCase().includes(q) ||
          (r.customer_phone && r.customer_phone.toLowerCase().includes(q)) ||
          r.operator_name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [records, search, typeFilter]);

  // 1-Click Full Sale Return -> creates sale_return & increases inventory stock
  const handleQuickReturn = async (sale: SaleRecord) => {
    const operator = window.prompt(
      `Process Sale Return for ${sale.invoice_no}?\nEnter Operator Name approving this return:`,
      sale.operator_name
    );
    if (!operator || !operator.trim()) return;

    const returnNo = `RET-${Date.now().toString().slice(-6)}`;

    const { data: retSale, error: retErr } = await supabase
      .from("sales")
      .insert({
        invoice_no: returnNo,
        customer_name: sale.customer_name,
        customer_phone: sale.customer_phone,
        operator_name: operator.trim(),
        transaction_type: "sale_return",
        returned_from_sale_id: sale.id,
        subtotal: sale.subtotal,
        discount: sale.discount,
        total: sale.total,
        paid_amount: sale.total,
        payment_method: sale.payment_method,
        notes: `Return against ${sale.invoice_no}`,
      })
      .select()
      .single();

    if (retErr || !retSale) {
      alert(`Return failed: ${retErr?.message}`);
      return;
    }

    const itemsToReturn = sale.sale_items.map((item) => ({
      sale_id: retSale.id,
      product_id: item.product_id,
      qty: item.qty,
      unit_cost: item.unit_cost,
      unit_price: item.unit_price,
      line_total: item.line_total,
    }));

    const { error: itemsErr } = await supabase
      .from("sale_items")
      .insert(itemsToReturn);

    if (itemsErr) {
      alert(`Error restoring items: ${itemsErr.message}`);
      return;
    }

    alert(
      `Sale Return ${returnNo} completed. Inventory stock increased automatically.`
    );
    await loadSales();
  };

  // Delete record -> trigger automatically reverses stock impact
  const handleDelete = async (sale: SaleRecord) => {
    const ok = window.confirm(
      `Delete ${sale.invoice_no}? Inventory stock will be automatically adjusted.`
    );
    if (!ok) return;

    const { error } = await supabase.from("sales").delete().eq("id", sale.id);
    if (error) {
      alert(`Delete failed: ${error.message}`);
      return;
    }
    setRecords((prev) => prev.filter((item) => item.id !== sale.id));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);

    const { error } = await supabase
      .from("sales")
      .update({
        customer_name: editing.customer_name.trim() || "Walk-in Customer",
        customer_phone: editing.customer_phone?.trim() || null,
        operator_name: editing.operator_name.trim() || "Admin",
        paid_amount: Number(editing.paid_amount) || 0,
        payment_method: editing.payment_method,
        notes: editing.notes?.trim() || null,
      })
      .eq("id", editing.id);

    setSavingEdit(false);
    if (error) {
      alert(`Update failed: ${error.message}`);
      return;
    }

    setRecords((prev) =>
      prev.map((r) => (r.id === editing.id ? editing : r))
    );
    setEditing(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sales & Returns History
          </h1>
          <p className="text-sm text-slate-500">
            Complete audit log with date, time, customer, phone, operator &
            stock returns
          </p>
        </div>
        <Link
          href="/pos"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          New POS Sale / Return
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          {(["all", "sale", "sale_return"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`rounded-xl px-3.5 py-2 text-xs font-medium sm:text-sm ${
                typeFilter === t
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-600"
              }`}
            >
              {t === "all"
                ? "All Records"
                : t === "sale"
                ? "Sales"
                : "Sale Returns"}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice, customer, phone, operator..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
      </div>

      {/* Records List */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading sales history...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No sales records found.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((s) => {
            const dt = new Date(s.created_at);
            const isReturn = s.transaction_type === "sale_return";
            return (
              <div
                key={s.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {s.invoice_no}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          isReturn
                            ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                            : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                        }`}
                      >
                        {isReturn
                          ? "SALE RETURN (+Stock)"
                          : "SALE (-Stock)"}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium uppercase text-slate-600">
                        {s.payment_method}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {dt.toLocaleDateString()} ·{" "}
                        {dt.toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                        <User className="h-3.5 w-3.5 text-slate-400" />
                        {s.customer_name}
                      </span>
                      {s.customer_phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {s.customer_phone}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-slate-700">
                        <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                        Operator: <strong>{s.operator_name}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <div className="text-left sm:text-right">
                      <p
                        className={`text-lg font-bold ${
                          isReturn ? "text-amber-700" : "text-slate-900"
                        }`}
                      >
                        {isReturn ? "-" : ""}
                        {Number(s.total).toFixed(2)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Paid: {Number(s.paid_amount).toFixed(2)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!isReturn && (
                        <button
                          type="button"
                          onClick={() => handleQuickReturn(s)}
                          title="Process Sale Return (Restock)"
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Return
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditing({ ...s })}
                        className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                        aria-label="Edit sale"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(s)}
                        className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                        aria-label="Delete sale"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Line Items Summary */}
                {s.sale_items && s.sale_items.length > 0 && (
                  <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    {s.sale_items.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between py-0.5"
                      >
                        <span>
                          {item.products?.name || "Item"} × {item.qty}{" "}
                          {item.products?.unit || ""}
                        </span>
                        <span className="font-medium text-slate-800">
                          {Number(item.line_total).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Sale Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Edit {editing.invoice_no}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Customer Name
              </label>
              <input
                type="text"
                value={editing.customer_name}
                onChange={(e) =>
                  setEditing({ ...editing, customer_name: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Customer Phone
              </label>
              <input
                type="tel"
                value={editing.customer_phone ?? ""}
                onChange={(e) =>
                  setEditing({ ...editing, customer_phone: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Operator Name
              </label>
              <input
                type="text"
                value={editing.operator_name}
                onChange={(e) =>
                  setEditing({ ...editing, operator_name: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Payment Method
                </label>
                <select
                  value={editing.payment_method}
                  onChange={(e) =>
                    setEditing({ ...editing, payment_method: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                  <option value="credit">Credit</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Paid Amount
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.paid_amount}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      paid_amount: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white"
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