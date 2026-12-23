"use client";

import * as React from "react";
import {
  LEAD_STAGES,
  TEAM_ASSIGNEES,
  type ContactProfile,
  type LeadStage,
} from "@/lib/inbox-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ContactEdit({
  contact,
  onSave,
  onCancel,
}: {
  contact: ContactProfile;
  onSave: (patch: Partial<ContactProfile>) => void;
  onCancel: () => void;
}) {
  const [name, setName] = React.useState(contact.name);
  const [phone, setPhone] = React.useState(contact.phone);
  const [email, setEmail] = React.useState(contact.email);
  const [company, setCompany] = React.useState(contact.company);
  const [stage, setStage] = React.useState<LeadStage>(contact.stage);
  const [leadRecord, setLeadRecord] = React.useState(contact.leadRecord);
  const [leadSource, setLeadSource] = React.useState(contact.leadSource);
  const [leadValue, setLeadValue] = React.useState(contact.leadValue);
  const [leadOwner, setLeadOwner] = React.useState(contact.leadOwner);
  const [tagsRaw, setTagsRaw] = React.useState(contact.tags.join(", "));
  const [segmentsRaw, setSegmentsRaw] = React.useState(
    contact.segments.join(", "),
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parseList = (raw: string) =>
      raw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

    onSave({
      name: name.trim() || contact.name,
      phone: phone.trim() || contact.phone,
      email: email.trim(),
      company: company.trim(),
      stage,
      leadRecord: leadRecord.trim(),
      leadSource: leadSource.trim(),
      leadValue: leadValue.trim(),
      leadOwner: leadOwner.trim(),
      tags: parseList(tagsRaw),
      segments: parseList(segmentsRaw),
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onCancel();
        }
      }}
      className="space-y-2.5 rounded-[10px] border border-white/[0.08] bg-[#111923] p-3"
    >
      <div className="space-y-1">
        <label
          htmlFor="edit-contact-name"
          className="block text-[11px] font-medium text-[#8996A8]"
        >
          Name
        </label>
        <Input
          id="edit-contact-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-8 border-white/[0.08] bg-[#0B111A] text-xs text-[#F1F5F9] focus-visible:ring-[#34d399]"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor="edit-contact-phone"
          className="block text-[11px] font-medium text-[#8996A8]"
        >
          Phone
        </label>
        <Input
          id="edit-contact-phone"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="h-8 border-white/[0.08] bg-[#0B111A] text-xs text-[#F1F5F9] focus-visible:ring-[#34d399]"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor="edit-contact-email"
          className="block text-[11px] font-medium text-[#8996A8]"
        >
          Email
        </label>
        <Input
          id="edit-contact-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@company.com"
          className="h-8 border-white/[0.08] bg-[#0B111A] text-xs text-[#F1F5F9] focus-visible:ring-[#34d399]"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor="edit-contact-company"
          className="block text-[11px] font-medium text-[#8996A8]"
        >
          Company
        </label>
        <Input
          id="edit-contact-company"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          placeholder="Company name"
          className="h-8 border-white/[0.08] bg-[#0B111A] text-xs text-[#F1F5F9] focus-visible:ring-[#34d399]"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label
            htmlFor="edit-contact-stage"
            className="block text-[11px] font-medium text-[#8996A8]"
          >
            Lead stage
          </label>
          <select
            id="edit-contact-stage"
            value={stage}
            onChange={(e) => setStage(e.target.value as LeadStage)}
            className="h-8 w-full rounded-[10px] border border-white/[0.08] bg-[#0B111A] px-2 text-xs text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
          >
            {LEAD_STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="edit-contact-owner"
            className="block text-[11px] font-medium text-[#8996A8]"
          >
            Lead owner
          </label>
          <select
            id="edit-contact-owner"
            value={leadOwner}
            onChange={(e) => setLeadOwner(e.target.value)}
            className="h-8 w-full rounded-[10px] border border-white/[0.08] bg-[#0B111A] px-2 text-xs text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
          >
            {TEAM_ASSIGNEES.map((owner) => (
              <option key={owner} value={owner}>
                {owner}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label
            htmlFor="edit-contact-source"
            className="block text-[11px] font-medium text-[#8996A8]"
          >
            Source
          </label>
          <Input
            id="edit-contact-source"
            value={leadSource}
            onChange={(e) => setLeadSource(e.target.value)}
            placeholder="WhatsApp inbound"
            className="h-8 border-white/[0.08] bg-[#0B111A] text-xs text-[#F1F5F9] focus-visible:ring-[#34d399]"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="edit-contact-value"
            className="block text-[11px] font-medium text-[#8996A8]"
          >
            Lead value
          </label>
          <Input
            id="edit-contact-value"
            value={leadValue}
            onChange={(e) => setLeadValue(e.target.value)}
            placeholder="$2,400 / yr"
            className="h-8 border-white/[0.08] bg-[#0B111A] text-xs text-[#F1F5F9] focus-visible:ring-[#34d399]"
          />
        </div>
      </div>

      <div className="space-y-1">
        <label
          htmlFor="edit-contact-lead"
          className="block text-[11px] font-medium text-[#8996A8]"
        >
          Lead record
        </label>
        <Input
          id="edit-contact-lead"
          value={leadRecord}
          onChange={(e) => setLeadRecord(e.target.value)}
          className="h-8 border-white/[0.08] bg-[#0B111A] text-xs text-[#F1F5F9] focus-visible:ring-[#34d399]"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor="edit-contact-tags"
          className="block text-[11px] font-medium text-[#8996A8]"
        >
          Tags (comma-separated)
        </label>
        <Input
          id="edit-contact-tags"
          value={tagsRaw}
          onChange={(e) => setTagsRaw(e.target.value)}
          placeholder="VIP, WhatsApp"
          className="h-8 border-white/[0.08] bg-[#0B111A] text-xs text-[#F1F5F9] focus-visible:ring-[#34d399]"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor="edit-contact-segments"
          className="block text-[11px] font-medium text-[#8996A8]"
        >
          Segments (comma-separated)
        </label>
        <Input
          id="edit-contact-segments"
          value={segmentsRaw}
          onChange={(e) => setSegmentsRaw(e.target.value)}
          placeholder="Sri Lanka SMB"
          className="h-8 border-white/[0.08] bg-[#0B111A] text-xs text-[#F1F5F9] focus-visible:ring-[#34d399]"
        />
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onCancel}
          className="h-7 text-xs text-[#8996A8] hover:bg-[#182330] hover:text-[#F1F5F9]"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          className="h-7 bg-[#34d399] text-xs font-semibold text-zinc-950 hover:bg-[#10b981]"
        >
          Save
        </Button>
      </div>
    </form>
  );
}
