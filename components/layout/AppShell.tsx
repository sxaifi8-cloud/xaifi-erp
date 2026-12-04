"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Receipt,
  Truck,
  Wallet,
  Users,
  UserCog,
  FileSpreadsheet,
  Store,
  SlidersHorizontal,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  LogIn,
  LogOut,
  UserCheck,
} from "lucide-react";
import { Footer } from "./Footer";

const STAFF_ROLES = new Set([
  "admin",
  "owner",
  "manager",
  "staff",
  "cashier",
  "order_booker",
  "rider",
]);

const staffNavItems = [
  { name: "Dashboard", href: "/", icon: LayoutDashboard },
  { name: "POS", href: "/pos", icon: ShoppingCart },
  { name: "Storefront", href: "/store", icon: Store },
  { name: "Catalog Setup", href: "/store/manage", icon: SlidersHorizontal },
  { name: "Inventory", href: "/inventory", icon: Package },
  { name: "Sales", href: "/sales", icon: Receipt },
  { name: "Purchases", href: "/purchases", icon: Truck },
  { name: "Expenses", href: "/expenses", icon: Wallet },
  { name: "Parties", href: "/parties", icon: Users },
  { name: "Staff & Salary", href: "/staff", icon: UserCog },
  { name: "Reports", href: "/reports", icon: FileSpreadsheet },
];

interface ActiveUserBadge {
  name: string;
  role: string;
  isStaff: boolean;
  email: string | null;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [activeUser, setActiveUser] = useState<ActiveUserBadge | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  const loadSessionUser = useCallback(async () => {
    setAuthLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setActiveUser(null);
      setAuthLoading(false);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, role")
      .or(
        `id.eq.${user.id},email.ilike.${user.email ?? "unknown@example.com"}`
      )
      .maybeSingle();

    const rawRole = (profile?.role || "customer").toLowerCase();
    const isStaff = STAFF_ROLES.has(rawRole);

    const displayName =
      profile?.full_name ||
      (user.user_metadata?.full_name as string) ||
      user.email?.split("@")[0] ||
      (isStaff ? "Staff User" : "Customer");

    setActiveUser({
      name: displayName,
      role: rawRole.replace("_", " ").toUpperCase(),
      isStaff,
      email: user.email ?? null,
    });
    setAuthLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadSessionUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      loadSessionUser();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, loadSessionUser]);

  const handleSignOut = async () => {
    setSigningOut(true);
    await supabase.auth.signOut();
    setActiveUser(null);
    setDrawerOpen(false);
    setSigningOut(false);
    router.push("/store");
    router.refresh();
  };

  const canSeeErpShell = !authLoading && activeUser?.isStaff === true;

  // Customer / Guest Storefront View: no ERP backend sidebar or staff links
  if (!canSeeErpShell) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4">
          <Link
            href="/store"
            className="flex items-center gap-2 text-base font-extrabold tracking-tight text-slate-900"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-xs font-extrabold text-white">
              XE
            </span>
            <span>Xaifi Store</span>
          </Link>

          <div className="flex items-center gap-2">
            {activeUser && !activeUser.isStaff && (
              <span className="hidden text-xs font-semibold text-slate-600 sm:inline">
                {activeUser.name}
              </span>
            )}
            {activeUser ? (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5 text-rose-600" />
                <span>Sign Out</span>
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Staff Login</span>
              </Link>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 p-3 sm:p-5">
          {children}
        </main>
        <Footer />
      </div>
    );
  }

  // Staff ERP Workspace
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-base font-bold tracking-tight text-slate-900">
            Xaifi ERP
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5 text-rose-600" />
            <span>Sign Out</span>
          </button>

          <Link
            href="/pos"
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
          >
            POS
          </Link>
        </div>
      </header>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[80vw] flex-col bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
              <span className="text-base font-bold text-slate-900">
                Xaifi ERP
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-slate-100 bg-slate-50/80 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900">
                    {activeUser?.name}
                  </p>
                  <span className="mt-0.5 inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                    {activeUser?.role}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {staffNavItems.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/" && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                      active
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
            </nav>
            <Footer />
          </aside>
        </div>
      )}

      <div className="flex flex-1">
        {!sidebarHidden && (
          <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
              <span className="text-base font-bold tracking-tight text-slate-900">
                Xaifi ERP
              </span>
              <button
                type="button"
                onClick={() => setSidebarHidden(true)}
                title="Hide Menu"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
                <span>Hide</span>
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {staffNavItems.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/" && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      active
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-slate-200 bg-slate-50/70 p-3">
              <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5">
                <div className="flex items-start gap-2">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                    <UserCheck className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-slate-900">
                      {activeUser?.name}
                    </p>
                    <span className="inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                      {activeUser?.role}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/60 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {signingOut ? "Signing out..." : "Sign Out"}
                </button>
              </div>
            </div>

            <Footer />
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
          {sidebarHidden && (
            <div className="hidden items-center justify-between border-b border-slate-200 bg-white px-4 py-2 lg:flex">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSidebarHidden(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                  Show Menu
                </button>
                <span className="text-xs font-semibold text-slate-500">
                  Xaifi ERP — Full-Screen Workspace
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs">
                  <span className="font-bold text-slate-900">
                    {activeUser?.name}
                  </span>
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                    {activeUser?.role}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          )}

          <main className="mx-auto w-full max-w-[1600px] flex-1 p-3 sm:p-5">
            {children}
          </main>
          <div className="hidden lg:block">
            <Footer />
          </div>
        </div>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-slate-200 bg-white lg:hidden">
        {[staffNavItems[0], staffNavItems[1], staffNavItems[2], staffNavItems[10]].map(
          (item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center py-2 text-[11px] font-medium ${
                  active ? "text-slate-900" : "text-slate-500"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.4]" : ""}`} />
                <span className="mt-0.5">{item.name}</span>
              </Link>
            );
          }
        )}
      </nav>
    </div>
  );
}