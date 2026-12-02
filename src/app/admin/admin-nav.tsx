"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [["/admin", "Visão geral"], ["/admin/organizacoes", "Organizações"], ["/admin/usuarios", "Usuários"], ["/admin/planos", "Planos"], ["/admin/pagamentos", "Pagamentos"],
  ["/admin/suporte", "Suporte"], ["/admin/contatos", "Contatos"], ["/admin/simulador", "Simulador"], ["/admin/logs", "Logs"]] as const;

export function AdminNav() {
  const p = usePathname();
  return (
    <nav className="hidden gap-1 overflow-x-auto md:flex">
      {ITEMS.map(([href, label]) => (
        <Link key={href} href={href} className={cn("rounded-md px-2.5 py-1 text-[13px] text-offwhite/70 hover:text-offwhite",
          (href === "/admin" ? p === href : p.startsWith(href)) && "bg-white/10 text-offwhite")}>{label}</Link>
      ))}
    </nav>
  );
}
