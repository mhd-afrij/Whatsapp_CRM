"use client";

import Link from "next/link";
import type { DashboardWhatsAppAccount } from "@whatsapp-crm/shared";
import { AlertTriangle, CheckCircle2, Smartphone, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function ConnectionHealthCard({
  accounts,
  selectedAccountId,
  onSelectAccount,
}: {
  accounts: DashboardWhatsAppAccount[];
  selectedAccountId: string | null;
  onSelectAccount: (accountId: string | null) => void;
}) {
  return (
    <section className="rounded-2xl border border-[#26364B] bg-[#111C2D] p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#F1F5F9]">
            WhatsApp Connection Health
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Multi-account session status and line throughput
          </p>
        </div>
        <Link
          href="/whatsapp"
          className="text-xs font-medium text-[#06D6B0] hover:underline"
        >
          Manage lines
        </Link>
      </div>

      {accounts.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#26364B] bg-[#0B1222] p-4 text-center">
          <p className="text-xs text-[#94A3B8]">
            No WhatsApp accounts configured yet.
          </p>
          <Link
            href="/whatsapp"
            className="mt-2 inline-block text-xs font-medium text-[#06D6B0] hover:underline"
          >
            Connect WhatsApp account
          </Link>
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {accounts.map((acc) => {
            const connected = acc.status === "CONNECTED";
            const hasError = acc.status === "ERROR" || Boolean(acc.lastError);
            const active = selectedAccountId === acc.id;
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => onSelectAccount(active ? null : acc.id)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors",
                  active
                    ? "border-[#06D6B0] bg-[#16243A]"
                    : "border-[#26364B] bg-[#0B1222] hover:border-[#26364B]/80 hover:bg-[#16243A]/60",
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={cn(
                      "rounded-lg p-1.5",
                      connected
                        ? "bg-[#10B981]/15 text-[#10B981]"
                        : hasError
                          ? "bg-[#F43F5E]/15 text-[#F43F5E]"
                          : "bg-[#94A3B8]/15 text-[#94A3B8]",
                    )}
                  >
                    {connected ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : hasError ? (
                      <AlertTriangle className="h-4 w-4" />
                    ) : (
                      <WifiOff className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-[#F1F5F9]">
                        {acc.name}
                      </span>
                      {acc.isDefault && (
                        <span className="rounded bg-[#06D6B0]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#06D6B0]">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="flex items-center gap-1 text-[11px] text-[#94A3B8] tabular-nums">
                      <Smartphone className="h-3 w-3" />
                      {acc.phoneNumber ? `+${acc.phoneNumber}` : acc.status}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 text-right text-[11px] tabular-nums">
                  <p className="font-medium text-[#F1F5F9]">
                    {acc.chatCount} chats
                  </p>
                  <p className="text-[#94A3B8]">
                    {acc.inboundCount} in · {acc.outboundCount} out
                    {acc.failedCount > 0 && (
                      <span className="ml-1 text-[#F43F5E]">
                        · {acc.failedCount} err
                      </span>
                    )}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
