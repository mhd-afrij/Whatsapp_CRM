"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { AuthUser } from "@whatsapp-crm/shared";
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Calendar,
  ChevronDown,
  Contact,
  History,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Tag,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { apiRequest, setStoredToken } from "@/lib/api";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  badge?: string;
  showStatusDot?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  { label: "Shared Inbox", href: "/inbox", icon: Inbox, badge: "14" },
  { label: "Contacts", href: "/contacts", icon: Contact },
  { label: "Leads & Pipeline", href: "/pipeline", icon: TrendingUp },
  { label: "Tasks & Calendar", href: "/tasks", icon: Calendar },
  { label: "Tags & Segments", href: "/tags", icon: Tag },
  { label: "Analytics & Reports", href: "/analytics", icon: BarChart3 },
  { label: "Team Management", href: "/team", icon: Users },
  {
    label: "WhatsApp Connection",
    href: "/whatsapp",
    icon: MessageSquare,
    showStatusDot: true,
  },
  { label: "Audit Logs", href: "/audit-logs", icon: History },
  { label: "Settings", href: "/settings", icon: Settings },
];

interface AppShellProps {
  children: ReactNode;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  fullBleed?: boolean;
}

export function AppShell({
  children,
  searchPlaceholder = "Search conversations, contacts, or tickets...",
  searchValue,
  onSearchChange,
  fullBleed = false,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ user: AuthUser }>("/api/v1/auth/me")
      .then((res) => {
        if (active) setCurrentUser(res.user);
      })
      .catch(() => {
        // Optional session check when running without login
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    try {
      await apiRequest("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // Ignore network errors on logout
    }
    setStoredToken(null);
    setCurrentUser(null);
    router.push("/login");
  }

  return (
    <div className="min-h-screen flex bg-background text-on-surface">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
        />
      )}

      {/* SideNavBar */}
      <aside
        className={cn(
          "fixed top-0 start-0 h-full w-64 flex flex-col z-40 bg-[#111827] text-white border-e border-[#1F2937] transition-transform duration-200 lg:translate-x-0",
          mobileOpen
            ? "translate-x-0"
            : "-translate-x-full rtl:translate-x-full",
        )}
      >
        {/* Header / Brand */}
        <div className="p-6 flex items-center justify-between border-b border-gray-800">
          <Link href="/" className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-white font-bold">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-[20px] leading-7 font-bold text-white tracking-tight">
                CRM Workspace
              </h1>
              <p className="text-[13px] leading-[18px] text-gray-400">
                Online Agent
              </p>
            </div>
          </Link>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 rounded text-gray-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center justify-between px-3 py-2.5 rounded-lg text-[14px] leading-5 transition-all duration-200",
                  isActive
                    ? "bg-[#16A34A] text-white font-bold shadow-sm"
                    : "text-gray-300 hover:bg-gray-800 hover:text-white",
                )}
              >
                <div className="flex items-center space-x-3">
                  <Icon
                    className={cn(
                      "w-[18px] h-[18px]",
                      isActive ? "text-white" : "text-gray-400",
                    )}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={cn(
                      "text-[11px] font-bold px-2 py-0.5 rounded-full",
                      isActive
                        ? "bg-white text-[#16A34A]"
                        : "bg-gray-800 text-gray-200",
                    )}
                  >
                    {item.badge}
                  </span>
                )}
                {item.showStatusDot && (
                  <span
                    className="w-2.5 h-2.5 rounded-full bg-success animate-pulse"
                    title="Connected"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-gray-800 flex items-center justify-between bg-[#0D1117]">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-full bg-primary/20 border border-primary/40 flex items-center justify-center text-xs font-bold text-primary-fixed">
              SL
            </div>
            <div>
              <p className="text-[13px] leading-[18px] font-bold text-white">
                Synthetix Live
              </p>
              <div className="flex items-center space-x-1.5">
                <span className="w-2 h-2 rounded-full bg-success" />
                <span className="text-[11px] text-gray-400">
                  Agent Status: Active
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition"
            title="Workspace Switcher"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:ms-64 flex flex-col min-h-dvh min-w-0">
        {/* TopAppBar */}
        <header className="sticky top-0 z-30 flex justify-between items-center px-4 sm:px-6 h-16 w-full bg-surface border-b border-border gap-3">
          <div className="flex items-center space-x-3 flex-1 min-w-0 max-w-md">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-on-surface-variant hover:bg-surface-container shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative w-full min-w-0">
              <span className="absolute inset-y-0 start-0 flex items-center ps-3 pointer-events-none text-on-surface-variant">
                <Search className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={searchValue}
                onChange={
                  onSearchChange
                    ? (e) => onSearchChange(e.target.value)
                    : undefined
                }
                placeholder={searchPlaceholder}
                className="w-full ps-10 pe-4 py-2 bg-surface-bright border border-border rounded-lg text-[14px] leading-5 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition"
              />
            </div>
          </div>

          {/* Trailing Actions */}
          <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
            <Link
              href="/inbox"
              className="bg-primary hover:bg-primary-hover text-white text-[14px] leading-5 font-medium px-3 sm:px-4 py-2 rounded-lg flex items-center space-x-2 transition shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Quick Create</span>
            </Link>
            <button
              type="button"
              aria-label="Notifications"
              className="relative p-2 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 end-1.5 w-2 h-2 bg-error rounded-full" />
            </button>
            <div className="h-6 w-px bg-border mx-1" />
            <div className="flex items-center space-x-3 p-1 rounded-lg">
              <div className="w-8 h-8 rounded-full bg-primary/15 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                {currentUser?.initials ?? "AR"}
              </div>
              <div className="hidden md:block text-start">
                <p className="text-[13px] leading-[18px] font-bold text-on-surface">
                  {currentUser?.fullName ?? "Alex Rivera"}
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  {currentUser?.role ?? "Senior Agent"}
                </p>
              </div>
              {currentUser ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign Out"
                  className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              ) : (
                <Link
                  href="/login"
                  className="text-[12px] font-medium text-primary hover:underline px-2 py-1"
                >
                  Sign In
                </Link>
              )}
              <ChevronDown className="w-4 h-4 text-on-surface-variant hidden" />
            </div>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main
          className={cn(
            "flex-1 bg-background",
            fullBleed ? "flex overflow-hidden" : "p-6 overflow-y-auto",
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
