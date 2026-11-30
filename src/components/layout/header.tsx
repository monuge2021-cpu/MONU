"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Bell, CircleHelp, LogOut, Menu, Search, Settings as SettingsIcon, User } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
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

const pageTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/inbox": "Live chat",
  "/contacts": "Contacts",
  "/pipelines": "Pipelines",
  "/broadcasts": "Campaigns",
  "/automations": "Automation",
  "/workspace": "Workspace",
  "/whatsapp-numbers": "WhatsApp Numbers",
  "/integrations": "Integrations",
  "/chatbot": "Chatbot",
  "/team": "Team Management",
  "/settings": "Settings",
};

const quickDestinations = [
  ["dashboard", "/dashboard"], ["chat", "/inbox"], ["inbox", "/inbox"],
  ["contacts", "/contacts"], ["templates", "/settings?tab=templates"],
  ["campaigns", "/broadcasts"], ["automation", "/automations"], ["chatbot", "/chatbot"],
  ["analytics", "/dashboard"], ["api", "/settings?tab=whatsapp"],
  ["webhook", "/settings?tab=whatsapp"], ["numbers", "/whatsapp-numbers"], ["integrations", "/integrations"], ["team", "/team"], ["settings", "/settings"],
] as const;

function getPageTitle(pathname: string): string {
  if (pageTitles[pathname]) return pageTitles[pathname];
  const match = Object.entries(pageTitles).find(([path]) =>
    pathname.startsWith(path),
  );
  return match ? match[1] : "Dashboard";
}

interface HeaderProps {
  /** Wired to the shell's drawer state. Used only on mobile — the
   *  hamburger button is hidden on lg+. */
  onOpenSidebar?: () => void;
}

export function Header({ onOpenSidebar }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, signOut } = useAuth();
  const [query, setQuery] = useState("");
  const title = getPageTitle(pathname);

  const initial =
    profile?.full_name?.charAt(0)?.toUpperCase() ??
    profile?.email?.charAt(0)?.toUpperCase() ??
    "U";

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = query.trim().toLowerCase();
    if (!normalized) return;
    const destination = quickDestinations.find(([label]) => label.includes(normalized) || normalized.includes(label));
    router.push(destination?.[1] ?? "/contacts");
    setQuery("");
  }

  return (
    <header className="app-header flex h-16 shrink-0 items-center justify-between gap-3 border-b px-4 lg:px-6">
      <div className="flex min-w-0 items-center gap-2">
        {/* Hamburger — mobile only. 44×44 hit target per Apple HIG. */}
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open menu"
          className="flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="hidden text-xs font-medium text-muted-foreground sm:block">WhatsApp Business</p>
          <h1 className="truncate text-base font-semibold text-foreground sm:text-lg">{title}</h1>
        </div>
      </div>

      <form onSubmit={handleSearch} className="relative hidden min-w-56 max-w-md flex-1 md:block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search workspace"
          placeholder="Search or jump to a workspace…"
          className="h-10 w-full rounded-xl border border-border bg-card py-2 pl-10 pr-3 text-sm text-foreground shadow-sm outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </form>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <Link href="/workspace" className="hidden h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground lg:inline-flex" title="Support and setup">
          <CircleHelp className="size-4" />
          <span>Support</span>
        </Link>
        <button type="button" aria-label="Notifications" title="Notifications" className="relative flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
          <Bell className="size-4" />
          <span className="absolute right-2 top-2 size-1.5 rounded-full bg-secondary" aria-hidden="true" />
        </button>
        <ThemeToggle />
      <DropdownMenu>
        <DropdownMenuTrigger
          className="flex items-center gap-2 rounded-lg p-1 transition-colors hover:bg-muted focus:bg-muted focus:outline-none data-popup-open:bg-muted sm:pr-2"
          aria-label="Open account menu"
        >
          <Avatar className="size-8">
            {profile?.avatar_url ? (
              <AvatarImage
                src={profile.avatar_url}
                alt={profile.full_name ?? "Avatar"}
              />
            ) : null}
            <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
              {initial}
            </AvatarFallback>
          </Avatar>
          <span className="hidden max-w-28 truncate text-sm font-medium text-foreground xl:inline">
            {profile?.full_name ?? "User"}
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={6}
          className="min-w-60 border-border bg-popover text-popover-foreground shadow-xl"
        >
          <div className="px-2 py-1.5">
            <p className="truncate text-sm font-semibold">
              {profile?.full_name ?? "User"}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {profile?.email ?? ""}
            </p>
          </div>
          <DropdownMenuSeparator className="bg-border" />
          <DropdownMenuItem
            render={
              <Link
                href="/settings?tab=profile"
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
                className="focus:bg-muted focus:text-foreground"
              />
            }
          >
            <SettingsIcon className="size-4" />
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
    </header>
  );
}
