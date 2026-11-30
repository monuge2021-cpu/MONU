"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { useTotalUnread } from "@/hooks/use-total-unread";
import {
  BarChart3,
  Bot,
  FileText,
  LayoutDashboard,
  MessageSquare,
  Users,
  GitBranch,
  Radio,
  Zap,
  Settings,
  PlugZap,
  Smartphone,
  Link2,
  UsersRound,
  Webhook,
  LogOut,
  User,
  X,
} from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const navigationGroups = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/inbox", label: "Live Chat", icon: MessageSquare },
      { href: "/contacts", label: "Contacts", icon: Users },
    ],
  },
  {
    label: "Engagement",
    items: [
      { href: "/settings?tab=templates", label: "Templates", icon: FileText },
      { href: "/broadcasts", label: "Campaigns", icon: Radio },
      { href: "/automations", label: "Automation", icon: Zap },
      { href: "/chatbot", label: "Chatbot", icon: Bot },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/dashboard?view=analytics", label: "Analytics", icon: BarChart3 },
      { href: "/pipelines", label: "Pipelines", icon: GitBranch },
    ],
  },
  {
    label: "Platform",
    items: [
      { href: "/whatsapp-numbers", label: "WhatsApp Numbers", icon: Smartphone },
      { href: "/settings?tab=whatsapp", label: "API Integration", icon: PlugZap },
      { href: "/integrations", label: "Integrations", icon: Link2 },
      { href: "/settings?tab=whatsapp&section=webhooks", label: "Webhooks", icon: Webhook },
      { href: "/team", label: "Team Management", icon: UsersRound },
    ],
  },
];

const bottomNavItems = [
  { href: "/settings", label: "Settings", icon: Settings },
];

interface SidebarProps {
  /** Controlled on mobile by the Header's hamburger button. Ignored on lg+. */
  open?: boolean;
  onClose?: () => void;
}

export function Sidebar({ open = false, onClose }: SidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { profile, signOut } = useAuth();
  const totalUnread = useTotalUnread();

  // Close the drawer when route changes — users opened it to navigate,
  // so once they pick a destination the drawer should get out of the way.
  useEffect(() => {
    onClose?.();
    // Only pathname drives this — onClose identity doesn't need to re-run it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Lock body scroll and allow Escape to close while the drawer is open on
  // mobile. No-ops on desktop because the sidebar isn't positioned there.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <>
      {/* Backdrop — only exists on mobile and only when open. Clicking
          it closes the drawer. Hidden from lg+ since the sidebar is
          part of the main flex row there. */}
      <button
        type="button"
        aria-label="Close menu"
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-sm transition-opacity lg:hidden",
          open
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0",
        )}
      />

      <aside
        className={cn(
          // Mobile: fixed drawer that slides in from the left.
          "app-sidebar fixed inset-y-0 left-0 z-40 flex h-full w-72 flex-col border-r",
          "transition-transform duration-200 ease-out will-change-transform",
          open ? "translate-x-0" : "-translate-x-full",
          // Desktop: static, always visible — reset all the mobile framing.
          "lg:static lg:z-0 lg:w-72 lg:translate-x-0 lg:transition-none",
        )}
        aria-label="Primary"
      >
        {/* Logo row. On mobile we put a close button here; on desktop the
            close button is hidden since the sidebar is always-visible. */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border px-4">
          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-sm shadow-primary/25">
              <MessageSquare className="h-4 w-4 text-white" />
            </div>
            <span className="text-sm font-semibold text-sidebar-foreground">WhatsApp Business</span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Grouped navigation keeps a growing WhatsApp SaaS workspace scannable. */}
        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Workspace navigation">
          <div className="space-y-5">
            {navigationGroups.map((group) => (
              <section key={group.label}>
                <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{group.label}</p>
                <ul className="flex flex-col gap-1">
                  {group.items.map((item) => {
                    const target = new URL(item.href, "http://workspace.local");
                    const targetParams = [...target.searchParams];
                    const isActive = pathname === target.pathname && (targetParams.length ? targetParams.every(([key, value]) => searchParams.get(key) === value) : !searchParams.toString());
                    const showUnreadDot = item.href === "/inbox" && totalUnread > 0 && !isActive;
                    return (
                      <li key={`${group.label}-${item.label}`}>
                        <Link
                          href={item.href}
                          className={cn(
                            "flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium",
                            isActive ? "app-nav-link-active" : "app-nav-link",
                          )}
                        >
                          <item.icon className="size-4 shrink-0" />
                          <span className="flex-1 truncate">{item.label}</span>
                          {showUnreadDot && (
                            <span aria-label={`${totalUnread} unread conversations`} className="relative flex size-2">
                              <span className="absolute inline-flex size-full animate-ping rounded-full bg-secondary opacity-75" />
                              <span className="relative inline-flex size-2 rounded-full bg-secondary" />
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          <div className="my-4 border-t border-sidebar-border" />
          <ul className="flex flex-col gap-1">
            {bottomNavItems.map((item) => {
              const isActive = pathname === item.href && !searchParams.toString();
              return (
                <li key={item.href}>
                  <Link href={item.href} className={cn("flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium", isActive ? "app-nav-link-active" : "app-nav-link")}>
                    <item.icon className="size-4" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* User section */}
        <div className="shrink-0 border-t border-sidebar-border p-3">
          <DropdownMenu>
            <DropdownMenuTrigger className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-sidebar-accent focus:bg-sidebar-accent focus:outline-none data-popup-open:bg-sidebar-accent">
              <Avatar className="size-8 shrink-0">
                {profile?.avatar_url ? (
                  <AvatarImage
                    src={profile.avatar_url}
                    alt={profile.full_name ?? "Avatar"}
                  />
                ) : null}
                <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
                  {profile?.full_name?.charAt(0)?.toUpperCase() ??
                    profile?.email?.charAt(0)?.toUpperCase() ??
                    "U"}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-sidebar-foreground">
                  {profile?.full_name ?? "User"}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {profile?.email ?? ""}
                </p>
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              side="top"
              sideOffset={6}
              className="min-w-56 border-border bg-popover text-popover-foreground shadow-xl"
            >
              <DropdownMenuItem
                render={
                  <Link
                    href="/settings?tab=profile"
                    onClick={onClose}
                    className="focus:bg-muted focus:text-foreground"
                  />
                }
              >
                <User className="size-4" />
                Profile
              </DropdownMenuItem>
              <DropdownMenuItem
                render={
                  <Link
                    href="/settings?tab=whatsapp"
                    onClick={onClose}
                    className="focus:bg-muted focus:text-foreground"
                  />
                }
              >
                <Settings className="size-4" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-border" />
              <DropdownMenuItem
                onClick={signOut}
                className="focus:bg-muted focus:text-foreground"
              >
                <LogOut className="size-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>
    </>
  );
}
