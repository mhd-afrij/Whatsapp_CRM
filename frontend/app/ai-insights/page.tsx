"use client";

import { Sparkles, TrendingUp, MessageSquare, Clock } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";

export default function AIInsightsPage() {
  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[28px] leading-9 font-bold text-[#F1F5F9]">
                AI Insights
              </h1>
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[#9B8AFF]/15 border border-[#9B8AFF]/30 text-[#9B8AFF]">
                Preview
              </span>
            </div>
            <p className="text-[14px] text-[#8996A8] mt-1">
              Conversation summaries, lead prioritization, and follow-up recommendations
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-[#111923]/90 backdrop-blur-md border border-[#9B8AFF]/25 rounded-2xl p-5">
            <div className="flex items-center gap-2 text-[#9B8AFF] mb-3">
              <Sparkles className="w-4 h-4" strokeWidth={1.5} />
              <h2 className="text-[15px] font-semibold text-[#F1F5F9]">
                Lead Prioritization
              </h2>
            </div>
            <p className="text-[13px] text-[#8996A8]">
              Connect an LLM provider in Settings to automatically score and rank incoming WhatsApp leads by intent.
            </p>
          </div>

          <div className="bg-[#111923]/90 backdrop-blur-md border border-[#00B8D9]/25 rounded-2xl p-5">
            <div className="flex items-center gap-2 text-[#00B8D9] mb-3">
              <MessageSquare className="w-4 h-4" strokeWidth={1.5} />
              <h2 className="text-[15px] font-semibold text-[#F1F5F9]">
                Conversation Summaries
              </h2>
            </div>
            <p className="text-[13px] text-[#8996A8]">
              Generate concise 3-bullet thread summaries for handoffs between agents in the Shared Inbox.
            </p>
          </div>

          <div className="bg-[#111923]/90 backdrop-blur-md border border-[#00D6A0]/25 rounded-2xl p-5">
            <div className="flex items-center gap-2 text-[#00D6A0] mb-3">
              <Clock className="w-4 h-4" strokeWidth={1.5} />
              <h2 className="text-[15px] font-semibold text-[#F1F5F9]">
                Smart Follow-Ups
              </h2>
            </div>
            <p className="text-[13px] text-[#8996A8]">
              Detect stalled deals in Leads &amp; Pipeline and suggest optimal follow-up windows.
            </p>
          </div>
        </div>

        <div className="bg-[#111923]/90 backdrop-blur-md border border-white/[0.08] rounded-2xl p-6">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-4 h-4 text-[#00D6A0]" strokeWidth={1.5} />
            <h3 className="text-[16px] font-semibold text-[#F1F5F9]">
              Integration Status
            </h3>
          </div>
          <p className="text-[13px] text-[#8996A8]">
            No external AI provider is currently configured. All metrics shown across the CRM use your live workspace data.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
