"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Wallet,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Calendar,
} from "lucide-react";

interface ExpenseRecord {
  id: string;
  category: string;
  amount: number;
  expense_date: string;
  notes: string | null;
  created_at: string;
}

export default function ExpensesPage() {
  const supabase = useMemo(() => createClient(), []);

  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Add Expense Form State
  const [category, setCategory] = useState("Rent");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState("2026-12-03");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Edit Expense Modal State
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("expenses")
      .select("*")
      .order("expense_date", { ascending: false });
    setExpenses((data as ExpenseRecord[]) ?? []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const totalExpenses = useMemo(
    () => expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [expenses]
  );

  const filtered = useMemo(() => {
    if (!search.trim()) return expenses;
    const q = search.toLowerCase();
    return expenses.filter(
      (e) =>
        e.category.toLowerCase().includes(q) ||
        e.expense_date.toLowerCase().includes(q) ||
        (e.notes && e.notes.toLowerCase().includes(q))
    );
  }, [expenses, search]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      alert("Enter a valid expense amount.");
      return;
    }

    setSaving(true);
    const { error } = await supabase.from("expenses").insert({
      category: category.trim() || "General Expense",
      amount: amt,
      expense_date: expenseDate || "2026-12-03",
      notes: notes.trim() || null,
    });

    setSaving(false);
    if (error) {
      alert(`Failed to save expense: ${error.message}`);
      return;
    }

    setAmount("");
    setNotes("");
    await loadExpenses();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);

    const { error } = await supabase
      .from("expenses")
      .update({
        category: editing.category.trim() || "General Expense",
        amount: Math.max(0, Number(editing.amount) || 0),
        expense_date: editing.expense_date,
        notes: editing.notes?.trim() || null,
      })
      .eq("id", editing.id);

    setSavingEdit(false);
    if (error) {
      alert(`Update failed: ${error.message}`);
      return;
    }

    setExpenses((prev) =>
      prev.map((item) => (item.id === editing.id ? editing : item))
    );
    setEditing(null);
  };

  const handleDelete = async (rec: ExpenseRecord) => {
    const ok = window.confirm(
      `Delete expense "${rec.category}" (${Number(rec.amount).toFixed(2)})?`
    );
    if (!ok) return;

    const { error } = await supabase
      .from("expenses")
      .delete()
      .eq("id", rec.id);
    if (error) {
      alert(`Delete failed: ${error.message}`);
      return;
    }
    setExpenses((prev) => prev.filter((item) => item.id !== rec.id));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Wallet className="h-6 w-6 text-slate-700" />
            Operating Expenses
          </h1>
          <p className="text-sm text-slate-500">
            Track daily & monthly overheads that feed into SOPL and Net Profit
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-right shadow-2xs">
          <span className="text-[11px] font-semibold uppercase text-slate-500">
            Total Recorded Expenses
          </span>
          <p className="text-lg font-bold text-rose-700">
            {totalExpenses.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Add Expense Form */}
      <form
        onSubmit={handleAddExpense}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:grid-cols-2 lg:grid-cols-5 sm:p-5"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Category *
          </label>
          <input
            type="text"
            required
            list="expense-categories"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Rent, Bills, Fuel..."
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
          <datalist id="expense-categories">
            <option value="Rent" />
            <option value="Electricity & Utility" />
            <option value="Internet & Software" />
            <option value="Fuel & Delivery" />
            <option value="Packaging & Bags" />
            <option value="Maintenance & Repairs" />
            <option value="Staff Salary" />
          </datalist>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Amount *
          </label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Date *
          </label>
          <input
            type="date"
            required
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Notes / Reference
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional details..."
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div className="flex flex-col justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {saving ? "Saving..." : "Add Expense"}
          </button>
        </div>
      </form>

      {/* Search Bar */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900">
          Expense History ({filtered.length})
        </h2>
        <div className="relative w-full max-w-xs">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search category, note, date..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm"
          />
        </div>
      </div>

      {/* Expense List */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading expenses...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No expenses recorded yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((rec) => (
            <div
              key={rec.id}
              className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    {rec.category}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                    <Calendar className="h-3 w-3 text-slate-400" />
                    {rec.expense_date}
                  </span>
                </div>
                {rec.notes && (
                  <p className="mt-1 text-xs text-slate-500">{rec.notes}</p>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <span className="text-base font-bold text-rose-700">
                  {Number(rec.amount).toFixed(2)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEditing({ ...rec })}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    aria-label={`Edit ${rec.category}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(rec)}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    aria-label={`Delete ${rec.category}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* EDIT EXPENSE MODAL */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Edit Expense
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
                Category *
              </label>
              <input
                type="text"
                required
                value={editing.category}
                onChange={(e) =>
                  setEditing({ ...editing, category: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Amount *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={editing.amount}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      amount: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Date *
                </label>
                <input
                  type="date"
                  required
                  value={editing.expense_date}
                  onChange={(e) =>
                    setEditing({ ...editing, expense_date: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Notes
              </label>
              <input
                type="text"
                value={editing.notes ?? ""}
                onChange={(e) =>
                  setEditing({ ...editing, notes: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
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
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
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