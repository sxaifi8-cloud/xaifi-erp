"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  UserCog,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Phone,
  Banknote,
  CheckCircle2,
} from "lucide-react";

type StaffRole = "admin" | "cashier" | "order_booker" | "rider";

interface StaffMember {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  designation: string | null;
  role: StaffRole;
  salary_base: number;
  is_active: boolean;
  created_at: string;
}

interface SalarySlip {
  id: string;
  staff_id: string;
  salary_month: string;
  basic_salary: number;
  bonus: number;
  deductions: number;
  net_paid: number;
  paid_date: string;
  created_at: string;
  profiles?: { full_name: string; role: string } | null;
}

const ROLE_LABELS: Record<StaffRole, string> = {
  admin: "Admin",
  cashier: "Cashier",
  order_booker: "Order Booker",
  rider: "Rider",
};

export default function StaffAndSalaryPage() {
  const supabase = useMemo(() => createClient(), []);

  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [slips, setSlips] = useState<SalarySlip[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"staff" | "salary">("staff");
  const [search, setSearch] = useState("");

  // Add Staff Modal
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [designation, setDesignation] = useState("");
  const [role, setRole] = useState<StaffRole>("cashier");
  const [salaryBase, setSalaryBase] = useState("0");
  const [savingStaff, setSavingStaff] = useState(false);

  // Edit Staff Modal
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [savingEditStaff, setSavingEditStaff] = useState(false);

  // Pay Salary Modal
  const [payingStaff, setPayingStaff] = useState<StaffMember | null>(null);
  const [salaryMonth, setSalaryMonth] = useState("2026-12");
  const [basicSalary, setBasicSalary] = useState("0");
  const [bonusAmount, setBonusAmount] = useState("0");
  const [deductionAmount, setDeductionAmount] = useState("0");
  const [paidDate, setPaidDate] = useState("2026-12-03");
  const [postToExpenses, setPostToExpenses] = useState(true);
  const [savingSlip, setSavingSlip] = useState(false);

  // Edit Salary Slip Modal
  const [editingSlip, setEditingSlip] = useState<SalarySlip | null>(null);
  const [savingEditSlip, setSavingEditSlip] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [staffRes, slipsRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("salary_slips")
        .select("*, profiles ( full_name, role )")
        .order("created_at", { ascending: false }),
    ]);

    setStaffList((staffRes.data as StaffMember[]) ?? []);
    setSlips((slipsRes.data as unknown as SalarySlip[]) ?? []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const totalMonthlyPayroll = useMemo(
    () =>
      staffList
        .filter((s) => s.is_active)
        .reduce((sum, s) => sum + Number(s.salary_base || 0), 0),
    [staffList]
  );

  const totalSalariesDisbursed = useMemo(
    () => slips.reduce((sum, sl) => sum + Number(sl.net_paid || 0), 0),
    [slips]
  );

  const filteredStaff = useMemo(() => {
    if (!search.trim()) return staffList;
    const q = search.toLowerCase();
    return staffList.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        (s.phone && s.phone.toLowerCase().includes(q)) ||
        (s.designation && s.designation.toLowerCase().includes(q))
    );
  }, [staffList, search]);

  const filteredSlips = useMemo(() => {
    if (!search.trim()) return slips;
    const q = search.toLowerCase();
    return slips.filter(
      (sl) =>
        sl.salary_month.toLowerCase().includes(q) ||
        (sl.profiles?.full_name &&
          sl.profiles.full_name.toLowerCase().includes(q))
    );
  }, [slips, search]);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSavingStaff(true);

    const { error } = await supabase.from("profiles").insert({
      full_name: fullName.trim(),
      phone: phone.trim() || null,
      email: email.trim() || null,
      designation: designation.trim() || null,
      role,
      salary_base: Number(salaryBase) || 0,
      is_active: true,
    });

    setSavingStaff(false);
    if (error) {
      alert(`Failed to add staff: ${error.message}`);
      return;
    }

    setShowAddStaff(false);
    setFullName("");
    setPhone("");
    setEmail("");
    setDesignation("");
    setRole("cashier");
    setSalaryBase("0");
    await loadAll();
  };

  const handleSaveEditStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    setSavingEditStaff(true);

    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: editingStaff.full_name.trim(),
        phone: editingStaff.phone?.trim() || null,
        email: editingStaff.email?.trim() || null,
        designation: editingStaff.designation?.trim() || null,
        role: editingStaff.role,
        salary_base: Number(editingStaff.salary_base) || 0,
        is_active: editingStaff.is_active,
      })
      .eq("id", editingStaff.id);

    setSavingEditStaff(false);
    if (error) {
      alert(`Update failed: ${error.message}`);
      return;
    }

    setStaffList((prev) =>
      prev.map((s) => (s.id === editingStaff.id ? editingStaff : s))
    );
    setEditingStaff(null);
  };

  const handleDeleteStaff = async (member: StaffMember) => {
    const ok = window.confirm(
      `Delete staff member "${member.full_name}"? This cannot be undone.`
    );
    if (!ok) return;

    const { error } = await supabase
      .from("profiles")
      .delete()
      .eq("id", member.id);
    if (error) {
      alert(`Delete failed: ${error.message}`);
      return;
    }
    setStaffList((prev) => prev.filter((s) => s.id !== member.id));
  };

  const openPayModal = (member: StaffMember) => {
    setPayingStaff(member);
    setSalaryMonth("2026-12");
    setBasicSalary(String(member.salary_base || 0));
    setBonusAmount("0");
    setDeductionAmount("0");
    setPaidDate("2026-12-03");
    setPostToExpenses(true);
  };

  const computedNetPay = useMemo(() => {
    const basic = Math.max(0, Number(basicSalary) || 0);
    const bonus = Math.max(0, Number(bonusAmount) || 0);
    const ded = Math.max(0, Number(deductionAmount) || 0);
    return Math.max(0, basic + bonus - ded);
  }, [basicSalary, bonusAmount, deductionAmount]);

  const handleIssueSalarySlip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingStaff) return;
    setSavingSlip(true);

    const basic = Math.max(0, Number(basicSalary) || 0);
    const bonus = Math.max(0, Number(bonusAmount) || 0);
    const ded = Math.max(0, Number(deductionAmount) || 0);
    const net = Math.max(0, basic + bonus - ded);

    const { error: slipErr } = await supabase.from("salary_slips").insert({
      staff_id: payingStaff.id,
      salary_month: salaryMonth.trim() || "2026-12",
      basic_salary: basic,
      bonus,
      deductions: ded,
      net_paid: net,
      paid_date: paidDate || "2026-12-03",
    });

    if (slipErr) {
      setSavingSlip(false);
      alert(`Failed to issue salary slip: ${slipErr.message}`);
      return;
    }

    if (postToExpenses && net > 0) {
      await supabase.from("expenses").insert({
        category: "Staff Salary",
        amount: net,
        expense_date: paidDate || "2026-12-03",
        notes: `Salary (${salaryMonth}) — ${payingStaff.full_name}`,
      });
    }

    setSavingSlip(false);
    setPayingStaff(null);
    await loadAll();
  };

  const handleSaveEditSlip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlip) return;
    setSavingEditSlip(true);

    const basic = Math.max(0, Number(editingSlip.basic_salary) || 0);
    const bonus = Math.max(0, Number(editingSlip.bonus) || 0);
    const ded = Math.max(0, Number(editingSlip.deductions) || 0);
    const net = Math.max(0, basic + bonus - ded);

    const { error } = await supabase
      .from("salary_slips")
      .update({
        salary_month: editingSlip.salary_month,
        basic_salary: basic,
        bonus,
        deductions: ded,
        net_paid: net,
        paid_date: editingSlip.paid_date,
      })
      .eq("id", editingSlip.id);

    setSavingEditSlip(false);
    if (error) {
      alert(`Update failed: ${error.message}`);
      return;
    }

    setEditingSlip(null);
    await loadAll();
  };

  const handleDeleteSlip = async (slip: SalarySlip) => {
    const ok = window.confirm(
      `Delete salary slip for ${slip.salary_month}? This cannot be undone.`
    );
    if (!ok) return;

    const { error } = await supabase
      .from("salary_slips")
      .delete()
      .eq("id", slip.id);
    if (error) {
      alert(`Delete failed: ${error.message}`);
      return;
    }
    setSlips((prev) => prev.filter((s) => s.id !== slip.id));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <UserCog className="h-6 w-6 text-slate-700" />
            Staff & Salary Management
          </h1>
          <p className="text-sm text-slate-500">
            Manage team roles (Admin, Cashier, Order Booker, Rider) & salary slips
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddStaff(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          Add Staff Member
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Total Staff
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {staffList.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Active Base Payroll / Mo
          </p>
          <p className="mt-2 text-2xl font-bold text-blue-700">
            {totalMonthlyPayroll.toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Total Salaries Paid
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {totalSalariesDisbursed.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("staff")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold sm:text-sm ${
              activeTab === "staff"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            Staff Directory ({staffList.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("salary")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold sm:text-sm ${
              activeTab === "salary"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            Salary Slips ({slips.length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, role, phone, month..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
      </div>

      {/* TAB 1: STAFF DIRECTORY */}
      {activeTab === "staff" ? (
        loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading staff...
          </div>
        ) : filteredStaff.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No staff members found. Click <strong>Add Staff Member</strong> to
            add one.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {filteredStaff.map((member) => (
              <div
                key={member.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                          {ROLE_LABELS[member.role] || member.role}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            member.is_active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {member.is_active ? "Active" : "Inactive"}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-base font-bold text-slate-900">
                        {member.full_name}
                      </h2>
                      {member.designation && (
                        <p className="text-xs text-slate-500">
                          {member.designation}
                        </p>
                      )}
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] uppercase text-slate-400">
                        Base Salary
                      </span>
                      <p className="text-base font-bold text-slate-900">
                        {Number(member.salary_base || 0).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  {member.phone && (
                    <p className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-600">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {member.phone}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => openPayModal(member)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    Pay Salary
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingStaff({ ...member })}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      aria-label={`Edit ${member.full_name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteStaff(member)}
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      aria-label={`Delete ${member.full_name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* TAB 2: SALARY SLIPS */
        loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading salary slips...
          </div>
        ) : filteredSlips.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No salary slips issued yet.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSlips.map((slip) => (
              <div
                key={slip.id}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {slip.profiles?.full_name || "Staff Member"}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {slip.salary_month}
                    </span>
                    <span className="text-xs text-slate-500">
                      Paid on {slip.paid_date}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Basic: {Number(slip.basic_salary).toFixed(2)} · Bonus: +
                    {Number(slip.bonus).toFixed(2)} · Deductions: -
                    {Number(slip.deductions).toFixed(2)}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <span className="text-base font-bold text-emerald-700">
                    Net: {Number(slip.net_paid).toFixed(2)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingSlip({ ...slip })}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSlip(slip)}
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* ADD STAFF MODAL */}
      {showAddStaff && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <form
            onSubmit={handleAddStaff}
            className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Add Staff Member
              </h3>
              <button
                type="button"
                onClick={() => setShowAddStaff(false)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Bilal Ahmed"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  System Role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as StaffRole)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="cashier">Cashier</option>
                  <option value="order_booker">Order Booker</option>
                  <option value="rider">Rider</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Base Salary / Mo
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={salaryBase}
                  onChange={(e) => setSalaryBase(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Designation
                </label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Counter / Route A"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddStaff(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingStaff}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
              >
                {savingStaff ? "Saving..." : "Save Staff"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT STAFF MODAL */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <form
            onSubmit={handleSaveEditStaff}
            className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Edit Staff Member
              </h3>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={editingStaff.full_name}
                onChange={(e) =>
                  setEditingStaff({ ...editingStaff, full_name: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  System Role
                </label>
                <select
                  value={editingStaff.role}
                  onChange={(e) =>
                    setEditingStaff({
                      ...editingStaff,
                      role: e.target.value as StaffRole,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="cashier">Cashier</option>
                  <option value="order_booker">Order Booker</option>
                  <option value="rider">Rider</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Base Salary
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editingStaff.salary_base}
                  onChange={(e) =>
                    setEditingStaff({
                      ...editingStaff,
                      salary_base: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Phone
              </label>
              <input
                type="tel"
                value={editingStaff.phone ?? ""}
                onChange={(e) =>
                  setEditingStaff({ ...editingStaff, phone: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={editingStaff.is_active}
                onChange={(e) =>
                  setEditingStaff({
                    ...editingStaff,
                    is_active: e.target.checked,
                  })
                }
              />
              Active Employee
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEditStaff}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
              >
                {savingEditStaff ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ISSUE SALARY SLIP MODAL */}
      {payingStaff && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <form
            onSubmit={handleIssueSalarySlip}
            className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Issue Salary Slip
                </h3>
                <p className="text-xs text-slate-500">
                  {payingStaff.full_name} ({ROLE_LABELS[payingStaff.role]})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingStaff(null)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Salary Month
                </label>
                <input
                  type="text"
                  required
                  value={salaryMonth}
                  onChange={(e) => setSalaryMonth(e.target.value)}
                  placeholder="2026-12"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Payment Date
                </label>
                <input
                  type="date"
                  required
                  value={paidDate}
                  onChange={(e) => setPaidDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Basic
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={basicSalary}
                  onChange={(e) => setBasicSalary(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Bonus
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={bonusAmount}
                  onChange={(e) => setBonusAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Deductions
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={deductionAmount}
                  onChange={(e) => setDeductionAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900">
              <span>Net Salary Payable:</span>
              <span className="text-emerald-700">
                {computedNetPay.toFixed(2)}
              </span>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={postToExpenses}
                onChange={(e) => setPostToExpenses(e.target.checked)}
              />
              Also record this payout in Expenses (for SOPL & Profit reports)
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingStaff(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingSlip}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
              >
                <CheckCircle2 className="h-4 w-4" />
                {savingSlip ? "Issuing..." : "Confirm & Pay"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT SALARY SLIP MODAL */}
      {editingSlip && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
          <form
            onSubmit={handleSaveEditSlip}
            className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Edit Salary Slip ({editingSlip.salary_month})
              </h3>
              <button
                type="button"
                onClick={() => setEditingSlip(null)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Basic
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editingSlip.basic_salary}
                  onChange={(e) =>
                    setEditingSlip({
                      ...editingSlip,
                      basic_salary: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Bonus
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editingSlip.bonus}
                  onChange={(e) =>
                    setEditingSlip({
                      ...editingSlip,
                      bonus: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Deductions
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editingSlip.deductions}
                  onChange={(e) =>
                    setEditingSlip({
                      ...editingSlip,
                      deductions: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSlip(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEditSlip}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
              >
                {savingEditSlip ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}