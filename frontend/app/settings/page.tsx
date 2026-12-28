"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  Building2,
  CreditCard,
  FileText,
  GitBranch,
  History,
  KeyRound,
  ListChecks,
  MessageSquare,
  Shield,
  ShieldAlert,
  Tags,
  Users,
  Workflow,
} from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { WorkspaceSection } from "@/components/settings/WorkspaceSection";
import { TeamRolesSection } from "@/components/settings/TeamRolesSection";
import { PermissionsMatrixSection } from "@/components/settings/PermissionsMatrixSection";
import {
  TemplatesSection,
  WhatsAppConnectionSection,
} from "@/components/settings/WhatsAppAndTemplatesSections";
import {
  CustomFieldsSection,
  PipelinesSection,
  TagsAndSegmentsSection,
} from "@/components/settings/PipelinesFieldsTagsSections";
import {
  AuditLogSection,
  AutomationsSection,
  BillingSection,
  DangerZoneSection,
  NotificationsSection,
  SecuritySection,
} from "@/components/settings/GovernanceSections";
import { cn } from "@/lib/utils";

type SectionId =
  | "workspace"
  | "team"
  | "roles"
  | "whatsapp"
  | "templates"
  | "pipelines"
  | "custom-fields"
  | "tags"
  | "automations"
  | "notifications"
  | "security"
  | "audit"
  | "billing"
  | "danger";

const NAV_GROUPS: {
  group: string;
  items: { id: SectionId; label: string; icon: typeof Building2 }[];
}[] = [
  {
    group: "Account",
    items: [
      { id: "workspace", label: "Workspace", icon: Building2 },
      { id: "team", label: "Team & roles", icon: Users },
      { id: "roles", label: "Roles & permissions", icon: KeyRound },
    ],
  },
  {
    group: "Messaging",
    items: [
      { id: "whatsapp", label: "WhatsApp connection", icon: MessageSquare },
      { id: "templates", label: "Message templates", icon: FileText },
      { id: "notifications", label: "Notifications", icon: Bell },
      { id: "automations", label: "Automations", icon: Workflow },
    ],
  },
  {
    group: "CRM Data",
    items: [
      { id: "pipelines", label: "Pipelines & stages", icon: GitBranch },
      { id: "custom-fields", label: "Custom fields", icon: ListChecks },
      { id: "tags", label: "Tags & segments", icon: Tags },
    ],
  },
  {
    group: "Governance",
    items: [
      { id: "security", label: "Security", icon: Shield },
      { id: "audit", label: "Audit log", icon: History },
      { id: "billing", label: "Billing & plan", icon: CreditCard },
      { id: "danger", label: "Danger zone", icon: ShieldAlert },
    ],
  },
];

export default function SettingsPage() {
  const [active, setActive] = useState<SectionId>("workspace");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasUnsavedChanges]);

  const handleSelectSection = (next: SectionId) => {
    if (next === active) return;
    if (
      hasUnsavedChanges &&
      !window.confirm(
        "You have unsaved changes. Discard them and leave this section?",
      )
    ) {
      return;
    }
    setHasUnsavedChanges(false);
    setActive(next);
  };

  return (
    <AppShell fullBleed>
      <div className="flex flex-col lg:flex-row lg:h-[calc(100vh-4rem)] lg:overflow-hidden bg-[#080C12]">
        {/* Flush Settings Sub-Navigation Rail */}
        <aside className="w-full lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-e border-white/[0.07] bg-[#0B111A]/60 lg:overflow-y-auto">
          <div className="px-5 pt-5 pb-3.5 border-b border-white/[0.06]">
            <h1 className="text-lg font-semibold tracking-tight text-[#F1F5F9]">
              Settings
            </h1>
            <p className="text-xs text-[#8996A8] mt-0.5">
              Workspace &amp; governance controls
            </p>
          </div>

          <nav
            aria-label="Settings sections"
            className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible"
          >
            {NAV_GROUPS.map((group) => (
              <div
                key={group.group}
                className="flex lg:flex-col gap-0.5 lg:mb-4 last:lg:mb-0 shrink-0"
              >
                <p className="hidden lg:block px-3 pb-1.5 pt-1 text-[11px] font-medium text-[#64748B]">
                  {group.group}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = active === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectSection(item.id)}
                      className={cn(
                        "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors text-left whitespace-nowrap cursor-pointer",
                        isActive
                          ? "bg-[#00D6A0]/10 text-[#00D6A0]"
                          : item.id === "danger"
                            ? "text-red-300/90 hover:bg-red-500/10 hover:text-red-200"
                            : "text-[#94A3B8] hover:bg-white/[0.04] hover:text-[#F1F5F9]",
                      )}
                    >
                      {isActive ? (
                        <span className="hidden lg:block absolute start-0 top-1/2 -translate-y-1/2 h-4 w-[3px] rounded-e-full bg-[#00D6A0]" />
                      ) : null}
                      <Icon className="h-4 w-4 shrink-0 opacity-85" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        {/* Main Content Canvas */}
        <main className="flex-1 min-w-0 lg:overflow-y-auto px-5 sm:px-8 py-6">
          <div className="w-full">
            {active === "workspace" && (
              <WorkspaceSection onDirtyChange={setHasUnsavedChanges} />
            )}
            {active === "team" && <TeamRolesSection />}
            {active === "roles" && <PermissionsMatrixSection />}
            {active === "whatsapp" && <WhatsAppConnectionSection />}
            {active === "templates" && <TemplatesSection />}
            {active === "pipelines" && <PipelinesSection />}
            {active === "custom-fields" && <CustomFieldsSection />}
            {active === "tags" && <TagsAndSegmentsSection />}
            {active === "automations" && <AutomationsSection />}
            {active === "notifications" && <NotificationsSection />}
            {active === "security" && <SecuritySection />}
            {active === "audit" && <AuditLogSection />}
            {active === "billing" && <BillingSection />}
            {active === "danger" && <DangerZoneSection />}
          </div>
        </main>
      </div>
    </AppShell>
  );
}
