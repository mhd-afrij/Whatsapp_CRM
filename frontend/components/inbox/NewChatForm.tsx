"use client";

import * as React from "react";
import { X } from "lucide-react";
import { APPROVED_TEMPLATES } from "@/lib/inbox-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneNumberInput } from "@/components/ui/PhoneNumberInput";

export function NewChatForm({
  onSubmit,
  onClose,
}: {
  onSubmit: (input: {
    name: string;
    phone: string;
    templateId: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}) {
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [phoneValid, setPhoneValid] = React.useState(true);
  const [phoneErr, setPhoneErr] = React.useState<string | null>(null);
  const [templateId, setTemplateId] = React.useState(
    APPROVED_TEMPLATES[0]?.id ?? "tpl-greeting",
  );
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!phoneValid) {
      setError(phoneErr ?? "Enter a valid WhatsApp number.");
      return;
    }
    setSubmitting(true);
    const res = await onSubmit({ name, phone, templateId });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? "Unable to start chat.");
      return;
    }
    onClose();
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      onKeyDown={handleKeyDown}
      aria-label="New WhatsApp chat"
      className="space-y-2.5 border-b border-white/[0.08] bg-[#0B111A] p-3"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[#F1F5F9]">New chat</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close new chat form"
          className="rounded-md p-1 text-[#8996A8] hover:bg-[#182330] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="space-y-1">
        <label
          htmlFor="new-chat-name"
          className="block text-[11px] font-medium text-[#8996A8]"
        >
          Contact name
        </label>
        <Input
          id="new-chat-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Kasun Perera"
          className="h-8 border-white/[0.08] bg-[#111923] text-xs text-[#F1F5F9] focus-visible:ring-[#34d399]"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor="new-chat-phone"
          className="block text-[11px] font-medium text-[#8996A8]"
        >
          WhatsApp number
        </label>
        <PhoneNumberInput
          id="new-chat-phone"
          size="compact"
          required
          value={phone}
          onChange={setPhone}
          onValidationChange={(valid, err) => {
            setPhoneValid(valid);
            setPhoneErr(err);
          }}
          aria-label="WhatsApp number"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor="new-chat-template"
          className="block text-[11px] font-medium text-[#8996A8]"
        >
          Approved template
        </label>
        <select
          id="new-chat-template"
          value={templateId}
          onChange={(e) => setTemplateId(e.target.value)}
          className="h-8 w-full rounded-[10px] border border-white/[0.08] bg-[#111923] px-2.5 text-xs text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
        >
          {APPROVED_TEMPLATES.map((tpl) => (
            <option key={tpl.id} value={tpl.id}>
              {tpl.name} ({tpl.category})
            </option>
          ))}
        </select>
      </div>

      <p className="text-[11px] leading-relaxed text-[#8996A8]">
        WhatsApp only allows an approved template to start a chat. The chat
        stays template-only until the contact replies.
      </p>

      {error && (
        <p role="alert" className="text-[11px] text-[#f87171]">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClose}
          className="h-7 text-xs text-[#8996A8] hover:bg-[#182330] hover:text-[#F1F5F9]"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={submitting}
          className="h-7 bg-[#34d399] text-xs font-semibold text-zinc-950 hover:bg-[#10b981]"
        >
          {submitting ? "Sending..." : "Send template"}
        </Button>
      </div>
    </form>
  );
}
