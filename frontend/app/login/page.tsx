"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Shield,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { AuthUser } from "@whatsapp-crm/shared";
import { apiRequest, setStoredToken } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("alex@synthetix.io");
  const [password, setPassword] = useState("password123");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{
        user: AuthUser;
        token?: string;
        accessToken?: string;
      }>(
        "/api/v1/auth/login",
        {
          method: "POST",
          body: JSON.stringify({ email, password, rememberDevice }),
        },
      );
      setStoredToken(data.token ?? data.accessToken ?? null);
      router.push("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to sign in right now",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-surface">
      {/* Left Enterprise Security Panel */}
      <div className="relative flex flex-col justify-between p-8 sm:p-12 lg:p-16 bg-[#0B111A] border-e border-white/[0.08]">
        {/* Top Brand */}
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-white shadow-sm">
            <Shield className="w-5 h-5" />
          </div>
          <span className="text-[18px] font-bold text-on-surface tracking-tight">
            Synthetix Enterprise
          </span>
        </div>

        {/* Center Hero Copy & Feature Cards */}
        <div className="my-12 max-w-md space-y-6">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-[12px] font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Enterprise Grade Security
          </span>

          <div className="space-y-3">
            <h1 className="text-[30px] leading-[38px] font-bold text-on-surface tracking-tight">
              Multi-Agent Security &amp; Baileys Session Reliability
            </h1>
            <p className="text-[14px] leading-6 text-secondary-text">
              Manage your high-volume customer operations with end-to-end
              encryption, role-based access control, and resilient multi-device
              session handling built for scaling support teams.
            </p>
          </div>

          <div className="space-y-3 pt-2">
            <div className="bg-surface border border-border rounded-xl p-4 flex items-start space-x-3.5 shadow-sm">
              <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-[14px] font-semibold text-on-surface">
                  Encrypted State Management
                </h2>
                <p className="text-[12px] leading-5 text-secondary-text mt-0.5">
                  Baileys protocol integration ensures persistent, secure session
                  synchronization without downtime.
                </p>
              </div>
            </div>

            <div className="bg-surface border border-border rounded-xl p-4 flex items-start space-x-3.5 shadow-sm">
              <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-[14px] font-semibold text-on-surface">
                  Granular Agent Permissions
                </h2>
                <p className="text-[12px] leading-5 text-secondary-text mt-0.5">
                  Control department access, chat routing rules, and audit logs
                  with enterprise precision.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <p className="text-[12px] text-secondary-text">
          © 2026 Synthetix Enterprise. All rights reserved.
        </p>
      </div>

      {/* Right Sign In Form Panel */}
      <div className="flex flex-col justify-center items-center p-8 sm:p-12 lg:p-16 bg-surface">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-[24px] leading-8 font-bold text-on-surface">
              Welcome back to WhatsApp CRM
            </h2>
            <p className="text-[14px] text-secondary-text">
              Sign in to your team workspace
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-error-container text-on-error-container text-[13px] font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-[12px] font-medium text-on-surface"
              >
                Work Email
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 start-0 flex items-center ps-3 text-secondary-text pointer-events-none">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full ps-10 pe-4 py-2.5 bg-surface border border-border rounded-lg text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-[12px] font-medium text-on-surface"
                >
                  Password
                </label>
                <button
                  type="button"
                  className="text-[12px] font-medium text-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <span className="absolute inset-y-0 start-0 flex items-center ps-3 text-secondary-text pointer-events-none">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full ps-10 pe-10 py-2.5 bg-surface border border-border rounded-lg text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 end-0 flex items-center pe-3 text-secondary-text hover:text-on-surface"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <label className="flex items-center space-x-2 text-[13px] text-secondary-text cursor-pointer">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="rounded border-border text-primary focus:ring-primary"
              />
              <span>Remember this device for 30 days</span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-white font-medium text-[14px] py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 transition shadow-sm"
            >
              <span>{loading ? "Signing in..." : "Sign In"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-4 border-t border-border flex items-center justify-center gap-2 text-[12px] text-secondary-text">
            <CheckCircle2 className="w-4 h-4 text-primary" />
            <span>Secured with 256-bit TLS Enterprise Encryption</span>
          </div>

          <p className="text-center text-[12px] text-secondary-text">
            Demo workspace: <code className="text-on-surface">alex@synthetix.io</code>{" "}
            / <code className="text-on-surface">password123</code>
          </p>
        </div>
      </div>
    </div>
  );
}
