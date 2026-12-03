"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Users,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Phone,
  MapPin,
  ArrowDownLeft,
  ArrowUpRight,
  FileText,
} from "lucide-react";

interface Party {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  party_type: "customer" | "supplier";
  opening_balance: number;
  current_balance: number;
  created_at: string;
}

interface LedgerEntry {
  id: string;
  party_id: string;
  reference_type: string;
  debit: number;
  credit: number;
  notes: string | null;
  created_at: string;
}

export default function PartiesPage() {
  const supabase = useMemo(() => createClient(), []);

  const [parties, setParties] = useState<Party[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"all" | "customer" | "supplier">(
    "all"
  );
  const [search, setSearch] = useState("");

  // Add Party Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newType, setNewType] = useState<"customer" | "supplier">("customer");
  const [newOpeningBalance, setNewOpeningBalance] = useState("0");
  const [savingNew, setSavingNew] = useState(false);

  // Edit Party Modal State
  const [editing, setEditing] = useState<Party | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Payment / Settlement Modal State
  const [settlingParty, setSettlingParty] = useState<Party | null>(null);
  const [settleAmount, setSettleAmount] = useState("");
  const [settleNote, setSettleNote] = useState("");
  const [savingSettle, setSavingSettle] = useState(false);

  // Statement / Ledger Drawer State
  const [statementParty, setStatementParty] = useState<Party | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(false);

  const loadParties = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("parties")
      .select("*")
      .order("name", { ascending: true });
    setParties((data as Party[]) ?? []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadParties();
  }, [loadParties]);

  // Summary Totals for SOFP / Dashboard visibility
  const totalReceivables = useMemo(
    () =>
      parties
        .filter((p) => p.party_type === "customer")
        .reduce((sum, p) => sum + Math.max(0, Number(p.current_balance || 0)), 0),
    [parties]
  );

  const totalPayables = useMemo(
    () =>
      parties
        .filter((p) => p.party_type === "supplier")
        .reduce((sum, p) => sum + Math.max(0, Number(p.current_balance || 0)), 0),
    [parties]
  );

  const visibleParties = useMemo(() => {
    return parties.filter((p) => {
      if (activeTab !== "all" && p.party_type !== activeTab) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          (p.phone && p.phone.toLowerCase().includes(q)) ||
          (p.address && p.address.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [parties, activeTab, search]);

  const handleAddParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSavingNew(true);

    const openBal = Number(newOpeningBalance) || 0;

    const { data: created, error } = await supabase
      .from("parties")
      .insert({
        name: newName.trim(),
        phone: newPhone.trim() || null,
        address: newAddress.trim() || null,
        party_type: newType,
        opening_balance: openBal,
        current_balance: openBal,
      })
      .select()
      .single();

    if (error || !created) {
      setSavingNew(false);
      alert(`Failed to add party: ${error?.message}`);
      return;
    }

    if (openBal !== 0) {
      await supabase.from("ledger_entries").insert({
        party_id: created.id,
        reference_type: "opening_balance",
        debit: newType === "customer" ? openBal : 0,
        credit: newType === "supplier" ? openBal : 0,
        notes: "Opening Balance",
      });
    }

    setSavingNew(false);
    setShowAddModal(false);
    setNewName("");
    setNewPhone("");
    setNewAddress("");
    setNewOpeningBalance("0");
    await loadParties();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);

    const { error } = await supabase
      .from("parties")
      .update({
        name: editing.name.trim(),
        phone: editing.phone?.trim() || null,
        address: editing.address?.trim() || null,
        party_type: editing.party_type,
      })
      .eq("id", editing.id);

    setSavingEdit(false);
    if (error) {
      alert(`Update failed: ${error.message}`);
      return;
    }

    setParties((prev) =>
      prev.map((p) => (p.id === editing.id ? editing : p))
    );
    setEditing(null);
  };

  const handleDelete = async (party: Party) => {
    const ok = window.confirm(
      `Delete "${party.name}" and their ledger entries? This cannot be undone.`
    );
    if (!ok) return;

    const { error } = await supabase.from("parties").delete().eq("id", party.id);
    if (error) {
      alert(`Delete failed: ${error.message}`);
      return;
    }
    setParties((prev) => prev.filter((p) => p.id !== party.id));
  };

  // Record Payment Received from Debtor (Customer) or Paid to Creditor (Supplier)
  const handleRecordSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlingParty) return;

    const amt = Number(settleAmount);
    if (!amt || amt <= 0) {
      alert("Enter a payment amount greater than 0.");
      return;
    }

    setSavingSettle(true);
    const isCustomer = settlingParty.party_type === "customer";
    const nextBalance = Number(settlingParty.current_balance || 0) - amt;

    const [partyRes, ledgerRes] = await Promise.all([
      supabase
        .from("parties")
        .update({ current_balance: nextBalance })
        .eq("id", settlingParty.id),
      supabase.from("ledger_entries").insert({
        party_id: settlingParty.id,
        reference_type: isCustomer ? "payment_in" : "payment_out",
        debit: isCustomer ? 0 : amt,
        credit: isCustomer ? amt : 0,
        notes:
          settleNote.trim() ||
          (isCustomer
            ? "Cash/Bank received from Debtor"
            : "Cash/Bank paid to Creditor"),
      }),
    ]);

    setSavingSettle(false);

    if (partyRes.error || ledgerRes.error) {
      alert(
        `Failed to record payment: ${
          partyRes.error?.message || ledgerRes.error?.message
        }`
      );
      return;
    }

    setParties((prev) =>
      prev.map((p) =>
        p.id === settlingParty.id ? { ...p, current_balance: nextBalance } : p
      )
    );
    setSettlingParty(null);
    setSettleAmount("");
    setSettleNote("");
  };

  const openStatement = async (party: Party) => {
    setStatementParty(party);
    setLoadingLedger(true);
    const { data } = await supabase
      .from("ledger_entries")
      .select("*")
      .eq("party_id", party.id)
      .order("created_at", { ascending: false });
    setLedgerEntries((data as LedgerEntry[]) ?? []);
    setLoadingLedger(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Users className="h-6 w-6 text-slate-700" />
            Parties (Debtors & Creditors)
          </h1>
          <p className="text-sm text-slate-500">
            Trade Receivables (Customers), Trade Payables (Suppliers) & Ledger Statements
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          Add Debtor / Creditor
        </button>
      </div>

      {/* Receivables & Payables KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-slate-500">
              Trade Receivables (Debtors)
            </p>
            <span className="rounded-lg bg-emerald-50 p-1.5 text-emerald-700">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {totalReceivables.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Total amount customers owe your business
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-slate-500">
              Trade Payables (Creditors)
            </p>
            <span className="rounded-lg bg-rose-50 p-1.5 text-rose-700">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-700">
            {totalPayables.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Total amount owed to suppliers
          </p>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold sm:text-sm ${
              activeTab === "all"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            All ({parties.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("customer")}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold sm:text-sm ${
              activeTab === "customer"
                ? "bg-emerald-700 text-white"
                : "border border-slate-200 bg-white text-emerald-800"
            }`}
          >
            Debtors / Customers (
            {parties.filter((p) => p.party_type === "customer").length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("supplier")}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold sm:text-sm ${
              activeTab === "supplier"
                ? "bg-rose-700 text-white"
                : "border border-slate-200 bg-white text-rose-800"
            }`}
          >
            Creditors / Suppliers (
            {parties.filter((p) => p.party_type === "supplier").length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, address..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
      </div>

      {/* Party Cards */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading parties...
        </div>
      ) : visibleParties.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No debtors or creditors found. Click{" "}
          <strong>Add Debtor / Creditor</strong> to create one.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {visibleParties.map((party) => {
            const isCustomer = party.party_type === "customer";
            const bal = Number(party.current_balance || 0);

            return (
              <div
                key={party.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isCustomer
                            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                            : "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
                        }`}
                      >
                        {isCustomer ? "Debtor (Customer)" : "Creditor (Supplier)"}
                      </span>
                      <h2 className="mt-1.5 text-base font-bold text-slate-900">
                        {party.name}
                      </h2>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] uppercase text-slate-400">
                        Balance
                      </span>
                      <p
                        className={`text-base font-bold ${
                          bal > 0
                            ? isCustomer
                              ? "text-emerald-700"
                              : "text-rose-700"
                            : "text-slate-800"
                        }`}
                      >
                        {bal.toFixed(2)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                    {party.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {party.phone}
                      </p>
                    )}
                    {party.address && (
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {party.address}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSettlingParty(party);
                        setSettleAmount(bal > 0 ? bal.toFixed(2) : "");
                      }}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white ${
                        isCustomer
                          ? "bg-emerald-700 hover:bg-emerald-800"
                          : "bg-slate-900 hover:bg-slate-800"
                      }`}
                    >
                      {isCustomer ? "+ Receive" : "- Pay"}
                    </button>

                    <button
                      type="button"
                      onClick={() => openStatement(party)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Ledger
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing({ ...party })}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      aria-label={`Edit ${party.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(party)}
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      aria-label={`Delete ${party.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ADD PARTY MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <form
            onSubmit={handleAddParty}
            className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Add New Party
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Account Type *
              </label>
              <select
                value={newType}
                onChange={(e) =>
                  setNewType(e.target.value as "customer" | "supplier")
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="customer">
                  Trade Debtor (Customer — Receivable)
                </option>
                <option value="supplier">
                  Trade Creditor (Supplier — Payable)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Party / Business Name *
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Al-Madina General Store"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Opening Balance
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={newOpeningBalance}
                  onChange={(e) => setNewOpeningBalance(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Address / Area
              </label>
              <input
                type="text"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                placeholder="Shop #, Market, City"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingNew}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
              >
                {savingNew ? "Saving..." : "Save Party"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT PARTY MODAL */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Edit Party</h3>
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
                Name *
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

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Phone
              </label>
              <input
                type="tel"
                value={editing.phone ?? ""}
                onChange={(e) =>
                  setEditing({ ...editing, phone: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Address
              </label>
              <input
                type="text"
                value={editing.address ?? ""}
                onChange={(e) =>
                  setEditing({ ...editing, address: e.target.value })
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

      {/* PAYMENT RECEIVED / PAID MODAL */}
      {settlingParty && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <form
            onSubmit={handleRecordSettlement}
            className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {settlingParty.party_type === "customer"
                    ? "Receive Payment (Debtor)"
                    : "Pay Supplier (Creditor)"}
                </h3>
                <p className="text-xs text-slate-500">
                  {settlingParty.name} · Current Balance:{" "}
                  <strong>
                    {Number(settlingParty.current_balance).toFixed(2)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettlingParty(null)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Amount *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={settleAmount}
                onChange={(e) => setSettleAmount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Reference / Payment Note
              </label>
              <input
                type="text"
                value={settleNote}
                onChange={(e) => setSettleNote(e.target.value)}
                placeholder="e.g. Cash received / Online bank transfer"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSettlingParty(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingSettle}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
              >
                {savingSettle ? "Recording..." : "Confirm Payment"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LEDGER STATEMENT MODAL */}
      {statementParty && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Ledger Statement — {statementParty.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Closing Balance:{" "}
                  <strong>
                    {Number(statementParty.current_balance).toFixed(2)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStatementParty(null)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 divide-y divide-slate-100">
              {loadingLedger ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Loading ledger entries...
                </p>
              ) : ledgerEntries.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No ledger entries recorded yet.
                </p>
              ) : (
                ledgerEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold uppercase text-slate-800">
                        {entry.reference_type.replace("_", " ")}
                      </p>
                      <p className="text-slate-500">
                        {new Date(entry.created_at).toLocaleString()}
                        {entry.notes ? ` · ${entry.notes}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      {Number(entry.debit) > 0 && (
                        <p className="font-semibold text-rose-700">
                          Dr: {Number(entry.debit).toFixed(2)}
                        </p>
                      )}
                      {Number(entry.credit) > 0 && (
                        <p className="font-semibold text-emerald-700">
                          Cr: {Number(entry.credit).toFixed(2)}
                        </p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}