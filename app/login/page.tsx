"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Lock, Mail, LogIn, AlertCircle, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg("Enter both your email address and password.");
      return;
    }

    setLoading(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error || !data.user) {
      setLoading(false);
      setErrorMsg(error?.message || "Invalid email or password.");
      return;
    }

    // Check active staff profile if present in `profiles`
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, role, is_active")
      .or(
        `id.eq.${data.user.id},email.ilike.${data.user.email ?? email.trim()}`
      )
      .maybeSingle();

    if (profile && profile.is_active === false) {
      await supabase.auth.signOut();
      setLoading(false);
      setErrorMsg(
        "This staff account is marked inactive. Contact the store admin."
      );
      return;
    }

    setLoading(false);
    router.push(profile?.role === "cashier" ? "/pos" : "/");
    router.refresh();
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md items-center justify-center px-2">
      <div className="w-full space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Xaifi ERP Staff Login
            </h1>
            <p className="text-xs text-slate-500">
              Sign in with your assigned staff or cashier credentials
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="staff-email"
              className="block text-xs font-semibold text-slate-700"
            >
              Email Address
            </label>
            <div className="relative mt-1.5">
              <Mail className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                id="staff-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cashier@store.com"
                className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="staff-password"
              className="block text-xs font-semibold text-slate-700"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <Lock className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                id="staff-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" />
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <p className="text-center text-[11px] text-slate-400">
          Powered by Xaifi Digital Marketing Agency
        </p>
      </div>
    </div>
  );
}