import Link from "next/link";
import { AppShell } from "@/components/crm/AppShell";

interface SectionPlaceholderProps {
  title: string;
  description: string;
}

export function SectionPlaceholder({
  title,
  description,
}: SectionPlaceholderProps) {
  return (
    <AppShell>
      <div className="bg-surface border border-border rounded-xl p-8 max-w-2xl space-y-4 shadow-sm">
        <span className="inline-block bg-primary-container text-on-primary-container text-[12px] font-bold px-2.5 py-0.5 rounded-full">
          CRM Workspace
        </span>
        <h1 className="text-[28px] leading-9 font-bold text-on-surface">
          {title}
        </h1>
        <p className="text-[14px] leading-5 text-secondary-text">
          {description}
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-[14px] font-medium transition"
          >
            Back to Overview
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
