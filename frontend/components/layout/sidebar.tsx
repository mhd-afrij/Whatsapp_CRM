"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { User, Settings, MessageSquare, Bell, Zap, GitBranch, Workflow, Bot, Users } from "lucide-react";

interface NavItem {
  href: string;
  label: string;
  icon: typeof MessageSquare | typeof Bell | typeof Users | typeof GitBranch | typeof Workflow | typeof Bot;
  beta?: boolean;
}

const navItems = [
  { href: "/dashboard", label: "dashboard", icon: MessageSquare },
  { href: "/inbox", label: "inbox", icon: MessageSquare },
  { href: "/contacts", label: "contacts", icon: Users },
  { href: "/pipelines", label: "pipelines", icon: GitBranch },
  { href: "/broadcasts", label: "broadcasts", icon: Zap },
  { href: "/automations", label: "automations", icon: Zap },
  { href: "/flows", label: "flows", icon: Workflow, beta: true },
  { href: "/agents", label: "aiAgents", icon: Bot },
];

const bottomNavItems = [
  { href: "/settings", label: "settings", icon: Settings },
];

export function Sidebar({ open = false, onClose }: { open?: boolean; onClose?: () => void }) {
  const pathname = usePathname();

  return (
    <>
      {/* Mobile backdrop - closes sidebar on click */}
      <button
        type="button"
        aria-label="close menu"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-background/70 backdrop-blur-sm lg:hidden"
      />

      <aside
        className={cn(
          // Mobile: fixed drawer that slides in from left
          "fixed inset-y-0 left-0 z-40 flex h-full w-64 flex-col border-r border-border bg-card",
          "transition-transform duration-200 ease-out will-change-transform",
          open ? "translate-x-0" : "-translate-x-full",
          // Desktop: static, always visible — reset all mobile framing
          "lg:static lg:z-0 lg:w-60 lg:translate-x-0 lg:transition-none",
        )}
        aria-label="primary nav"
      >
        {/* Logo row */}
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <MessageSquare className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold text-on-surface">WhatsApp CRM</span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="close menu"
            className="flex h-9 w-9 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface lg:hidden"
          >
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Main navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="flex flex-col gap-1">
            {navItems.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href !== "/dashboard" && pathname.startsWith(item.href));

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors lg:py-2",
                      isActive
                        ? "bg-surface-container/50 text-primary"
                        : "text-on-surface-variant hover:bg-surface-container transition",
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                    <span className="flex-1">{item.label}</span>
                    {item.beta && (
                      <span
                        className="rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-300"
                      >
                        beta
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Bottom navigation */}
        <div className="my-4 border-t border-border" />

        <ul className="flex flex-col gap-1">
          {bottomNavItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors lg:py-2",
                    isActive ? "bg-surface-container/50 text-primary" : "text-on-surface-variant hover:bg-surface-container transition",
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </aside>
    </>
  );
}