"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MessageSquare,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { AuthUser } from "@whatsapp-crm/shared";
import { apiRequest, setStoredToken } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
      }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, rememberDevice }),
      });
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
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#0A0F14] text-[#EAF0F6]">
      {/* Left Brand & Architecture Column */}
      <div className="lg:col-span-7 flex flex-col justify-between p-8 sm:p-12 lg:p-16 bg-[#0A0F14] border-b lg:border-b-0 lg:border-e border-white/[0.06]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#1FD19A] text-[#04241A] flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </div>
          <span className="text-[16px] font-semibold tracking-tight text-[#EAF0F6]">
            WhatsApp CRM
          </span>
        </div>

        <div className="my-12 max-w-lg space-y-8">
          <div className="space-y-4">
            <h1 className="text-[34px] sm:text-[40px] leading-[1.15] font-bold tracking-tight text-[#EAF0F6]">
              One inbox for every business WhatsApp line.
            </h1>
            <p className="text-[15px] leading-relaxed text-[#93A1B0]">
              Connect multiple numbers, route customer threads across your team,
              and keep private internal notes separate from WhatsApp replies.
            </p>
          </div>

          <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
            <div className="py-4 flex items-start gap-3.5">
              <ShieldCheck className="w-5 h-5 text-[#1FD19A] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-[14px] font-semibold text-[#EAF0F6]">
                  Encrypted multi-device sessions
                </h2>
                <p className="text-[13px] text-[#93A1B0] mt-0.5">
                  Persistent Baileys credentials with automatic reconnection and
                  real-time delivery tracking.
                </p>
              </div>
            </div>
            <div className="py-4 flex items-start gap-3.5">
              <Users className="w-5 h-5 text-[#1FD19A] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-[14px] font-semibold text-[#EAF0F6]">
                  Role-based team access
                </h2>
                <p className="text-[13px] text-[#93A1B0] mt-0.5">
                  Organization-isolated conversations, assignment controls, and
                  complete audit trails.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-[12px] text-[#93A1B0]">
          Admin-managed workspace · Access is provisioned by your team
          administrator.
        </p>
      </div>

      {/* Right Sign-In Column */}
      <div className="lg:col-span-5 flex flex-col justify-center items-center p-8 sm:p-12 lg:p-14 bg-[#111820]">
        <div className="w-full max-w-sm space-y-7">
          <div className="space-y-1.5">
            <h2 className="text-[24px] leading-8 font-bold text-[#EAF0F6] tracking-tight">
              Sign in
            </h2>
            <p className="text-[14px] text-[#93A1B0]">
              Enter your workspace credentials to continue.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-[#FF8A8F]/10 border border-[#FF8A8F]/30 text-[#FF8A8F] text-[13px] font-medium"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-[12px] font-medium text-[#EAF0F6]"
              >
                Work Email
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 start-0 flex items-center ps-3.5 text-[#93A1B0] pointer-events-none">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full min-h-[44px] ps-10 pe-4 py-2.5 bg-[#0A0F14] border border-white/[0.08] rounded-xl text-[14px] text-[#EAF0F6] placeholder:text-[#93A1B0]/60 focus:outline-none focus:border-[#1FD19A] transition"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-[12px] font-medium text-[#EAF0F6]"
              >
                Password
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 start-0 flex items-center ps-3.5 text-[#93A1B0] pointer-events-none">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full min-h-[44px] ps-10 pe-11 py-2.5 bg-[#0A0F14] border border-white/[0.08] rounded-xl text-[14px] text-[#EAF0F6] placeholder:text-[#93A1B0]/60 focus:outline-none focus:border-[#1FD19A] transition"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 end-0 flex items-center pe-3.5 text-[#93A1B0] hover:text-[#EAF0F6] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-[13px] text-[#93A1B0] cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="w-4 h-4 rounded bg-[#0A0F14] border-white/[0.15] accent-[#1FD19A]"
              />
              <span>Remember this device for 30 days</span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] bg-[#1FD19A] hover:bg-[#19b887] disabled:opacity-60 text-[#04241A] font-semibold text-[14px] py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer mt-2"
            >
              <span>{loading ? "Signing in..." : "Sign In"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="pt-4 border-t border-white/[0.06] text-[12px] text-[#93A1B0] text-center">
            Need a password reset? Contact your workspace administrator.
          </p>
        </div>
      </div>
    </div>
  );
}
