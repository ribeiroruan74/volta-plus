import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Download, LogOut } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Badge, Button, Card, CardHeader } from "@/components/ui/primitives";
import { getUser } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { signOutEverywhere } from "@/app/(auth)/actions";
import { formatDateTime } from "@/lib/utils";
import { DeleteAccountForm, ProfileForm } from "./account-client";

export const metadata = { title: "Minha conta" };

export default async function Page() {
  const u = await getUser();
  if (!u) redirect("/entrar");
  const supabase = await createClient();
  const { data: del } = await supabase.from("account_deletion_requests").select("status, created_at").eq("user_id", u.user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <div className="flex items-center justify-between"><Logo /><Link href="/app" className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"><ArrowLeft className="size-4" />Voltar</Link></div>
      <h1 className="mt-10 text-2xl font-semibold tracking-[-0.03em]">Minha conta</h1>
      <p className="text-sm text-muted">{u.user.email} · último acesso {formatDateTime(u.user.last_sign_in_at)}</p>
      <div className="mt-8 grid gap-6">
        <Card><CardHeader title="Perfil" /><div className="p-5 pt-0"><ProfileForm name={u.profile?.full_name ?? ""} /></div></Card>
        <Card>
          <CardHeader title="Sessões" description="Encerra o acesso em todos os dispositivos, inclusive este." />
          <form action={signOutEverywhere} className="px-5 pb-5"><Button variant="outline"><LogOut />Sair de todos os dispositivos</Button></form>
        </Card>
        <Card>
          <CardHeader title="Privacidade (LGPD)" description="Baixe uma cópia dos seus dados pessoais ou solicite a exclusão da conta." />
          <div className="grid gap-4 px-5 pb-5">
            <Button asChild variant="outline" className="w-fit"><a href="/conta/exportar"><Download />Baixar meus dados</a></Button>
            {del?.status === "pending"
              ? <p className="text-sm"><Badge tone="warning">Exclusão solicitada</Badge> em {formatDateTime(del.created_at)}. Concluímos em até 15 dias.</p>
              : <DeleteAccountForm />}
          </div>
        </Card>
      </div>
    </main>
  );
}
