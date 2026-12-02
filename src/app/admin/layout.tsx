import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/org-context";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/shell/app-shell";
import { AdminNav } from "./admin-nav";

export const metadata = { title: "Super Admin" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await getUser();
  if (!u?.profile?.is_platform_admin) notFound();
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b bg-forest text-offwhite">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-6 px-6">
          <Link href="/admin" className="flex items-center gap-2"><Logo variant="inverse" /><span className="rounded bg-lime px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-forest">admin</span></Link>
          <AdminNav />
          <div className="flex-1" />
          <div className="[&_button]:text-offwhite/70"><ThemeToggle /></div>
          <Link href="/app" className="text-sm text-offwhite/70 hover:text-offwhite">Sair do admin</Link>
        </div>
      </header>
      <main className="mx-auto max-w-[1280px] px-6 py-8">{children}</main>
    </div>
  );
}
