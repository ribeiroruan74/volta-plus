import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { redirect } from "next/navigation";
import { ThemeToggle } from "@/components/shell/app-shell";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata = { title: "Carteira de benefícios" };

export default function WalletLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured) redirect("/configuracao");
  return (
    <div className="mx-auto min-h-dvh max-w-md px-4 pb-16">
      <header className="flex h-16 items-center justify-between">
        <Link href="/carteira/inicio"><Logo /></Link>
        <ThemeToggle />
      </header>
      {children}
    </div>
  );
}
