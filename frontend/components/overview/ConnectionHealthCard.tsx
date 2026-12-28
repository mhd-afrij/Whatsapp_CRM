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
    <section className="rounded-xl border border-[#1C2733] bg-[#111820] p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#EAF0F6]">
          WhatsApp Connection Health
        </h2>
        <Link
          href="/whatsapp"
          className="text-xs font-medium text-[#1FD19A] hover:underline"
        >
          Manage lines
        </Link>
      </div>

      {accounts.length === 0 ? (
        <div className="mt-3 rounded-lg border border-dashed border-[#1C2733] bg-[#0A0F14] p-4 text-center">
          <p className="text-xs text-[#93A1B0]">
            No WhatsApp accounts configured.
          </p>
          <Link
            href="/whatsapp"
            className="mt-1.5 inline-block text-xs font-medium text-[#1FD19A] hover:underline"
          >
            Connect WhatsApp account
          </Link>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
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
                  "flex w-full items-center justify-between gap-3 rounded-lg border p-2.5 text-left transition-colors",
                  active
                    ? "border-[#1FD19A] bg-[#16202A]"
                    : "border-[#1C2733] bg-[#0A0F14] hover:border-[#2A3A4B]",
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
