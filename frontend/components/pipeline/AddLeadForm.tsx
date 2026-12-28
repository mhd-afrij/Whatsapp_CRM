"use client";

import * as React from "react";

export function AddLeadForm({
  stageName,
  onSubmit,
  onCancel,
}: {
  stageName: string;
  onSubmit: (data: { title: string; company: string; value: number }) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = React.useState("");
  const [company, setCompany] = React.useState("");
  const [valueDigits, setValueDigits] = React.useState("");
  const titleRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !company.trim()) return;
    onSubmit({
      title: title.trim(),
      company: company.trim(),
      value: valueDigits ? Number.parseInt(valueDigits, 10) : 0,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      aria-label={`Add lead to ${stageName}`}
      className="space-y-2 rounded-[12px] border border-[#344453] bg-[#0A0F14] p-3"
    >
      <div>
        <label htmlFor={`add-title-${stageName}`} className="sr-only">
          Lead title
        </label>
        <input
          ref={titleRef}
          id={`add-title-${stageName}`}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Lead title"
          required
          className="w-full rounded-[8px] border border-[#344453] bg-[#111820] px-2.5 py-1.5 text-xs text-[#EAF0F6] placeholder:text-[#93A1B0]/70 focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]/60"
        />
      </div>

      <div>
        <label htmlFor={`add-company-${stageName}`} className="sr-only">
          Company name
        </label>
        <input
          id={`add-company-${stageName}`}
          type="text"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          placeholder="Company"
          required
          className="w-full rounded-[8px] border border-[#344453] bg-[#111820] px-2.5 py-1.5 text-xs text-[#EAF0F6] placeholder:text-[#93A1B0]/70 focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]/60"
        />
      </div>

      <div>
        <label htmlFor={`add-value-${stageName}`} className="sr-only">
          Annual value in dollars
        </label>
        <input
          id={`add-value-${stageName}`}
          type="text"
          inputMode="numeric"
          value={valueDigits}
          onChange={(e) => setValueDigits(e.target.value.replace(/\D/g, ""))}
          placeholder="Annual value (digits only)"
          className="w-full rounded-[8px] border border-[#344453] bg-[#111820] px-2.5 py-1.5 text-xs text-[#EAF0F6] tabular-nums placeholder:text-[#93A1B0]/70 focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]/60"
        />
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-[8px] border border-[#222D38] px-2.5 py-1 text-xs font-medium text-[#93A1B0] hover:text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="rounded-[8px] bg-[#1FD19A] px-2.5 py-1 text-xs font-semibold text-[#04241A] hover:bg-[#19B987] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
        >
          Add lead
        </button>
      </div>
    </form>
  );
}
