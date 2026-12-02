"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { NAV_ICONS } from "./nav-icons";
import { ChevronsUpDown, PanelLeftClose, PanelLeftOpen, Menu, X, Moon, Sun, LogOut, Plus, Check, Bell, ShieldCheck, User } from "lucide-react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { Badge } from "@/components/ui/primitives";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip,
} from "@/components/ui/overlays";
import { signOut } from "@/app/(auth)/actions";
import { cn } from "@/lib/utils";
import type { NavItem } from "@/lib/navigation";

type Org = { slug: string; trade_name: string; product: string; is_demo: boolean };

export function AppShell({
  children, nav, org, orgs, user, productLabel, banners, unread,
}: {
  children: React.ReactNode;
  nav: NavItem[];
  org: Org;
  orgs: Org[];
  user: { name: string; email: string; isPlatformAdmin: boolean; role: string };
  productLabel: string;
  banners: React.ReactNode;
  unread: number;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const base = `/app/${org.slug}`;

  useEffect(() => {
    try { setCollapsed(localStorage.getItem("volta.sidebar") === "1"); } catch { /* armazenamento indisponível */ }
  }, []);
  useEffect(() => setMobileOpen(false), [pathname]);
  const toggle = () => {
    setCollapsed((c) => {
      try { localStorage.setItem("volta.sidebar", c ? "0" : "1"); } catch {}
      return !c;
    });
  };

  const groups = nav.reduce<Record<string, NavItem[]>>((acc, i) => ((acc[i.group] ??= []).push(i), acc), {});

  const sidebar = (isMobile: boolean) => {
    const c = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col">
        <div className={cn("flex h-14 items-center px-3", c ? "justify-center" : "justify-between")}>
          <Link href={base} className="px-1">{c ? <LogoMark className="size-7" /> : <Logo />}</Link>
          {isMobile ? (
            <button onClick={() => setMobileOpen(false)} className="rounded-md p-1.5 hover:bg-surface-2" aria-label="Fechar menu"><X className="size-4" /></button>
          ) : !c && (
            <button onClick={toggle} className="rounded-md p-1.5 text-muted hover:bg-surface-2" aria-label="Recolher menu"><PanelLeftClose className="size-4" /></button>
          )}
        </div>

        <div className="px-3 pb-2">
          <DropdownMenu>
            <DropdownMenuTrigger className={cn("flex w-full items-center gap-2 rounded-xl border bg-surface p-2 text-left hover:bg-surface-2 outline-none", c && "justify-center p-1.5")}>
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-forest text-[12px] font-semibold text-lime">{org.trade_name.slice(0, 1)}</span>
              {!c && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{org.trade_name}</span>
                    <span className="block truncate text-[11px] text-muted">{productLabel}</span>
                  </span>
                  <ChevronsUpDown className="size-3.5 text-muted" />
                </>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-64">
              <DropdownMenuLabel>Suas organizações</DropdownMenuLabel>
              {orgs.map((o) => (
                <DropdownMenuItem key={o.slug} asChild>
                  <Link href={`/app/${o.slug}`}>
                    <span className="grid size-5 place-items-center rounded bg-surface-2 text-[10px] font-semibold">{o.trade_name.slice(0, 1)}</span>
                    <span className="flex-1 truncate">{o.trade_name}</span>
                    {o.is_demo && <Badge tone="lime">demo</Badge>}
                    {o.slug === org.slug && <Check />}
                  </Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild><Link href="/onboarding"><Plus />Nova organização</Link></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {Object.entries(groups).map(([group, items]) => (
            <div key={group} className="mt-4 first:mt-2">
              {!c && <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted/80">{group}</p>}
              <ul className="grid gap-0.5">
                {items.map((item) => {
                  const Icon = NAV_ICONS[item.icon] ?? NAV_ICONS.Circle;
                  const href = base + item.href;
                  const active = item.href === "" ? pathname === base : pathname.startsWith(href);
                  const planned = item.status === "planned";
                  const content = (
                    <span className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13.5px] transition-colors",
                      c && "justify-center px-0 py-2",
                      active ? "bg-forest text-offwhite dark:bg-lime dark:text-forest font-medium" : "text-foreground/80 hover:bg-surface-2",
                      planned && "pointer-events-none opacity-45",
                    )}>
                      <Icon className="size-[17px] shrink-0" strokeWidth={1.8} />
                      {!c && <span className="flex-1 truncate">{item.label}</span>}
                      {!c && planned && <span className="text-[10px] text-muted">em breve</span>}
                    </span>
                  );
                  const el = planned ? <span aria-disabled>{content}</span> : <Link href={href}>{content}</Link>;
                  return <li key={item.key}>{c ? <Tooltip content={planned ? `${item.label} (em breve)` : item.label}>{el}</Tooltip> : el}</li>;
                })}
              </ul>
            </div>
          ))}
        </nav>

        {!isMobile && c && (
          <div className="p-3 flex justify-center">
            <button onClick={toggle} className="rounded-md p-1.5 text-muted hover:bg-surface-2" aria-label="Expandir menu"><PanelLeftOpen className="size-4" /></button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-dvh">
      {banners}
      <div className="flex">
        <aside className={cn("sticky top-0 hidden h-dvh shrink-0 border-r bg-background transition-[width] duration-200 md:block", collapsed ? "w-[64px]" : "w-[248px]")}>
          {sidebar(false)}
        </aside>
        {mobileOpen && (
          <div className="fixed inset-0 z-40 md:hidden">
            <div className="absolute inset-0 bg-forest/40" onClick={() => setMobileOpen(false)} />
            <aside className="absolute inset-y-0 left-0 w-[272px] bg-background shadow-2xl animate-rise">{sidebar(true)}</aside>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur-md sm:px-6">
            <button className="rounded-md p-1.5 hover:bg-surface-2 md:hidden" onClick={() => setMobileOpen(true)} aria-label="Abrir menu"><Menu className="size-5" /></button>
            <div className="flex-1" />
            <ThemeToggle />
            <Tooltip content="Notificações" side="bottom">
              <Link href={`${base}/notificacoes`} className="relative rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-foreground" aria-label="Notificações">
                <Bell className="size-[18px]" />
                {unread > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-[#7bbf3a] ring-2 ring-background" />}
              </Link>
            </Tooltip>
            <DropdownMenu>
              <DropdownMenuTrigger className="ml-1 grid size-8 place-items-center rounded-full bg-surface-2 text-[13px] font-semibold outline-none ring-ring focus-visible:ring-2">
                {user.name.slice(0, 1).toUpperCase()}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <div className="px-2 py-1.5">
                  <p className="text-sm font-medium truncate">{user.name}</p>
                  <p className="text-xs text-muted truncate">{user.email}</p>
                  <p className="text-[11px] text-muted mt-1">{user.role}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild><Link href="/conta"><User />Minha conta</Link></DropdownMenuItem>
                {user.isPlatformAdmin && <DropdownMenuItem asChild><Link href="/admin"><ShieldCheck />Super Admin</Link></DropdownMenuItem>}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => signOut()}><LogOut />Sair</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </header>
          <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>
    </div>
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <Tooltip content={resolvedTheme === "dark" ? "Modo claro" : "Modo escuro"} side="bottom">
      <button onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-foreground" aria-label="Alternar tema">
        {mounted && resolvedTheme === "dark" ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
      </button>
    </Tooltip>
  );
}
