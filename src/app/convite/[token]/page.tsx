import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Button, Card } from "@/components/ui/primitives";
import { getUser } from "@/lib/org-context";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata = { title: "Convite" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isSupabaseConfigured) redirect("/configuracao");
  const u = await getUser();
  if (!u) redirect(`/entrar?next=/convite/${token}`);

  async function accept() {
    "use server";
    const supabase = await createClient();
    const { data: orgId, error } = await supabase.rpc("accept_invitation", { p_token: token });
    if (error) redirect(`/convite/${token}?erro=${encodeURIComponent(error.code === "P0001" || error.code === "42501" ? error.message : "Não foi possível aceitar")}`);
    const { data: org } = await supabase.from("organizations").select("slug").eq("id", orgId).single();
    redirect(`/app/${org!.slug}`);
  }

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <Card className="w-full max-w-sm p-8 text-center">
        <div className="flex justify-center"><Logo /></div>
        <h1 className="mt-8 text-xl font-semibold tracking-tight">Você foi convidado</h1>
        <p className="mt-2 text-sm text-muted">Entrando como <b className="text-foreground">{u.user.email}</b>. O convite só funciona para o e-mail para o qual foi enviado.</p>
        <form action={accept} className="mt-6"><Button size="lg" className="w-full">Aceitar convite</Button></form>
        <Link href="/app" className="mt-4 inline-block text-sm text-muted hover:text-foreground">Agora não</Link>
      </Card>
    </main>
  );
}
