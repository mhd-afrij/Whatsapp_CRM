"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  FileText,
  GitBranch,
  Inbox,
  LayoutGrid,
  LogOut,
  MessageSquare,
  RefreshCw,
  Settings,
  User,
  Users,
  UserCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { apiRequest, setStoredToken } from "@/lib/api";
import { closeWhatsAppSocket } from "@/lib/socket";

interface NavChild {
  label: string;
  href: string;
}

interface NavGroup {
  id: string;
  label: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  liveDot?: boolean;
  children?: NavChild[];
}

const NAV_GROUPS: NavGroup[] = [
  { id: "overview", label: "Overview", href: "/", icon: LayoutGrid },
  {
    id: "inbox",
    label: "Inbox",
    icon: Inbox,
    children: [
      { label: "Shared Inbox", href: "/inbox" },
      { label: "Unassigned", href: "/inbox?filter=unassigned" },
      { label: "Mine", href: "/inbox?filter=mine" },
    ],
  },
  {
    id: "pipeline",
    label: "Pipeline",
    icon: GitBranch,
    children: [
      { label: "Leads", href: "/leads" },
      { label: "Stages", href: "/leads?view=stages" },
      { label: "Forecast", href: "/leads?view=forecast" },
    ],
  },
  {
    id: "contacts",
    label: "Contacts",
    icon: Users,
    children: [
      { label: "All", href: "/contacts" },
      { label: "Segments", href: "/tags?tab=segments" },
      { label: "Tags", href: "/tags" },
    ],
  },
  {
    id: "tasks",
    label: "Tasks & Calendar",
    href: "/tasks",
    icon: CalendarCheck,
  },
  {
    id: "analytics",
    label: "Analytics",
    icon: BarChart3,
    children: [
      { label: "Reports", href: "/analytics" },
      { label: "Channels", href: "/analytics?tab=channels" },
    ],
  },
  { id: "team", label: "Team", href: "/team", icon: UserCheck },
  {
    id: "whatsapp",
    label: "WhatsApp",
    icon: MessageSquare,
    liveDot: true,
    children: [
      { label: "Connection", href: "/whatsapp" },
      { label: "Templates", href: "/whatsapp?tab=templates" },
    ],
  },
  { id: "settings", label: "Settings", href: "/settings", icon: Settings },
  { id: "audit", label: "Audit Logs", href: "/audit", icon: FileText },
];

export interface OverviewSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
  userName?: string;
  userRole?: string;
  whatsappConnected?: boolean;
}

function SidebarBody({
  collapsed,
  onToggleCollapse,
  onNavigate,
  userName,
  userRole,
  whatsappConnected,
}: {
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  userName: string;
  userRole: string;
  whatsappConnected: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>({
    inbox: true,
    whatsapp: true,
  });

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const initials = React.useMemo(() => {
    const parts = userName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "MA";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
  }, [userName]);

  const handleSignOut = async () => {
    try {
      await apiRequest("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // Proceed with local cleanup even if session already expired.
    }
    setStoredToken(null);
    closeWhatsAppSocket();
    router.push("/login");
  };

  return (
    <div className="flex h-full flex-col bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-zinc-200 px-3 dark:border-zinc-800",
          collapsed ? "justify-center" : "justify-between",
        )}
      >
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:focus-visible:ring-[#818cf8]"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[#4f46e5] text-white dark:bg-[#818cf8] dark:text-zinc-950">
            <MessageSquare className="size-4" />
          </span>
          {!collapsed && (
            <span className="truncate text-sm font-semibold tracking-tight">
              CRM Workspace
            </span>
          )}
        </Link>
        {onToggleCollapse && !collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            className="inline-flex size-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <ChevronLeft className="size-4" />
          </button>
        )}
      </div>

      {onToggleCollapse && collapsed && (
        <div className="flex justify-center border-b border-zinc-200 py-2 dark:border-zinc-800">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="inline-flex size-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      )}

      <nav
        aria-label="Workspace navigation"
        className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3"
      >
        {NAV_GROUPS.map((group) => {
          const Icon = group.icon;
          const isChildActive = Boolean(
            group.children?.some((c) => pathname === c.href.split("?")[0]),
          );
          const isActive =
            (group.href && pathname === group.href) || isChildActive;
          const isOpen = Boolean(openGroups[group.id]);

          if (!group.children) {
            return (
              <Link
                key={group.id}
                href={group.href ?? "/"}
                onClick={onNavigate}
                title={collapsed ? group.label : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:focus-visible:ring-[#818cf8]",
                  collapsed && "justify-center px-2",
                  isActive
                    ? "bg-[#eef2ff] text-[#4f46e5] dark:bg-indigo-500/15 dark:text-[#818cf8]"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100",
                )}
              >
                <Icon className="size-4 shrink-0" />
                {!collapsed && <span className="truncate">{group.label}</span>}
              </Link>
            );
          }

          if (collapsed) {
            return (
              <Link
                key={group.id}
                href={group.children[0]?.href ?? "/"}
                onClick={onNavigate}
                title={group.label}
                className={cn(
                  "relative flex items-center justify-center rounded-[10px] p-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:focus-visible:ring-[#818cf8]",
                  isActive
                    ? "bg-[#eef2ff] text-[#4f46e5] dark:bg-indigo-500/15 dark:text-[#818cf8]"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100",
                )}
              >
                <Icon className="size-4 shrink-0" />
                {group.liveDot && whatsappConnected && (
                  <span
                    aria-label="WhatsApp connected"
                    className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[#15803d]"
                  />
                )}
              </Link>
            );
          }

          return (
            <div key={group.id} className="space-y-0.5">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleGroup(group.id)}
                className={cn(
                  "flex w-full items-center justify-between rounded-[10px] px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:focus-visible:ring-[#818cf8]",
                  isActive
                    ? "text-[#4f46e5] dark:text-[#818cf8]"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100",
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon className="size-4 shrink-0" />
                  <span className="truncate">{group.label}</span>
                  {group.liveDot && whatsappConnected && (
                    <span
                      title="WhatsApp connection live"
                      aria-label="WhatsApp connection live"
                      className="size-2 shrink-0 rounded-full bg-[#15803d]"
                    />
                  )}
                </span>
                <ChevronDown
                  className={cn(
                    "size-3.5 shrink-0 transition-transform",
                    isOpen ? "rotate-0" : "-rotate-90",
                  )}
                />
              </button>

              {isOpen && (
                <div className="ml-5 space-y-0.5 border-l border-zinc-200 pl-2.5 dark:border-zinc-800">
                  {group.children.map((child) => {
                    const childActive = pathname === child.href;
                    return (
                      <Link
                        key={child.href}
                        href={child.href}
                        onClick={onNavigate}
                        className={cn(
                          "block rounded-lg px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:focus-visible:ring-[#818cf8]",
                          childActive
                            ? "bg-[#eef2ff] text-[#4f46e5] dark:bg-indigo-500/15 dark:text-[#818cf8]"
                            : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100",
                        )}
                      >
                        {child.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-zinc-200 p-2 dark:border-zinc-800">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Account menu"
            className={cn(
              "flex w-full items-center gap-2.5 rounded-[10px] p-2 text-left transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:hover:bg-zinc-900 dark:focus-visible:ring-[#818cf8]",
              collapsed && "justify-center px-1",
            )}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#eef2ff] text-xs font-semibold text-[#4f46e5] dark:bg-indigo-500/20 dark:text-[#818cf8]">
              {initials}
            </span>
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold">
                    {userName}
                  </span>
                  <span className="block truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                    {userRole}
                  </span>
                </span>
                <ChevronsUpDown className="size-3.5 shrink-0 text-zinc-400" />
              </>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" sideOffset={8}>
            <DropdownMenuItem onClick={() => router.push("/settings")}>
              <User className="size-3.5" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push("/whatsapp")}>
              <RefreshCw className="size-3.5" />
              Workspace switch
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={handleSignOut}
              className="text-[#dc3c3d] dark:text-[#f87171]"
            >
              <LogOut className="size-3.5" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

export function OverviewSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onMobileOpenChange,
  userName = "MBM Afrij",
  userRole = "Owner",
  whatsappConnected = true,
}: OverviewSidebarProps) {
  return (
    <>
      <aside
        className={cn(
          "hidden shrink-0 border-r border-zinc-200 transition-[width] duration-200 lg:block dark:border-zinc-800",
          collapsed ? "w-[68px]" : "w-[248px]",
        )}
      >
        <div className="sticky top-0 h-dvh">
          <SidebarBody
            collapsed={collapsed}
            onToggleCollapse={onToggleCollapse}
            userName={userName}
            userRole={userRole}
            whatsappConnected={whatsappConnected}
          />
        </div>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
        <SheetContent title="Workspace navigation">
          <SidebarBody
            collapsed={false}
            onNavigate={() => onMobileOpenChange(false)}
            userName={userName}
            userRole={userRole}
            whatsappConnected={whatsappConnected}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
