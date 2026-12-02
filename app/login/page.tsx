"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, ErrorBanner } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error while signing in");
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(role: "manager" | "viewer") {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Demo sign in failed");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error while signing in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F4EF] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#DDD8CC] rounded-[4px] p-6">
        <div className="flex items-center gap-2.5 mb-5">
          <img
            src="/rotabase-logo.jpg"
            alt="Rotabase logo"
            className="w-9 h-9 rounded-[4px] border border-[#E0E2DC] object-cover"
          />
          <div>
            <h1 className="text-[18px] font-semibold text-[#16181D]">
              Rotabase Operations Ledger
            </h1>
            <p className="text-[12px] text-[#5B6070]">
              Smart Roster Management System
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4">
            <ErrorBanner message={error} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-[12px] font-medium text-[#16181D] mb-1"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="manager@rotabase.local"
              className="w-full px-3 py-2 text-[13px] border border-[#DDD8CC] rounded-[4px] bg-white"
            />
          </div>
          <div>
            <label
              htmlFor="password"
              className="block text-[12px] font-medium text-[#16181D] mb-1"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 text-[13px] border border-[#DDD8CC] rounded-[4px] bg-white"
            />
          </div>

          <Button type="submit" loading={loading} className="w-full">
            Sign in to Rotabase
          </Button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#DDD8CC] space-y-3">
          <div className="text-[12px] font-medium text-[#202522]">
            Public Evaluation Access
          </div>
          <div className="grid grid-cols-1 gap-2">
            <Button
              type="button"
              variant="primary"
              loading={loading}
              onClick={() => handleDemoLogin("manager")}
            >
              Quick Sign In: Operations Manager (Demo)
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={loading}
              onClick={() => handleDemoLogin("viewer")}
            >
              Quick Sign In: Read-Only Viewer
            </Button>
          </div>
          <div className="text-[11px] text-[#5B6070] space-y-0.5">
            <p>
              <span className="font-mono-data">manager</span> - full roster generation, edits, impact &amp; publishing.
            </p>
            <p>
              <span className="font-mono-data">viewer</span> - read-only inspection across all five stakeholder views.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
