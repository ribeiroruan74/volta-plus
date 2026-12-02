"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Copy, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardHeader, Input, NativeSelect } from "@/components/ui/primitives";
import { inviteSupplier } from "../../_compras/actions";
import { formatDateTime } from "@/lib/utils";

export function InviteSuppliers({ slug, quotationId, editable, invited, suppliers }: {
  slug: string; quotationId: string; editable: boolean;
  invited: { id: string; name: string; status: string; responded_at: string | null }[];
  suppliers: { id: string; name: string }[];
}) {
  const [sel, setSel] = useState("");
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const [pending, start] = useTransition();
  const send = (id: string, name: string) => start(async () => {
    const r = await inviteSupplier(slug, quotationId, id);
    if (r.ok && r.data) { setLink({ name, url: r.data }); setSel(""); } else if (!r.ok) toast.error(r.error);
  });
  return (
    <Card className="h-fit">
      <CardHeader title="Fornecedores convidados" description="Cada fornecedor recebe um link próprio para responder, sem precisar de conta." />
      <div className="grid gap-3 px-5 pb-5">
        {link && (
          <div className="rounded-xl bg-lime/40 p-3 dark:bg-lime/10">
            <p className="text-xs">Link para <b>{link.name}</b> — aparece só agora; envie por WhatsApp ou e-mail:</p>
            <div className="mt-2 flex gap-2"><Input readOnly value={link.url} className="font-mono text-[11px]" />
              <Button size="icon" variant="outline" aria-label="Copiar" onClick={() => { navigator.clipboard.writeText(link.url); toast.success("Link copiado"); }}><Copy /></Button></div>
          </div>
        )}
        {invited.length === 0 && <p className="text-sm text-muted">Nenhum fornecedor convidado.</p>}
        {invited.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-2 text-sm">
            <span><b className="font-medium">{s.name}</b>{s.responded_at && <span className="block text-xs text-muted">respondeu {formatDateTime(s.responded_at)}</span>}</span>
            <div className="flex items-center gap-1">
              <Badge tone={s.status === "responded" ? "success" : "warning"}>{s.status === "responded" ? "respondeu" : "aguardando"}</Badge>
              {editable && <Button size="sm" variant="ghost" disabled={pending} onClick={() => send(s.id, s.name)} title="Gera um novo link e invalida o anterior">Novo link</Button>}
            </div>
          </div>
        ))}
        {editable && (suppliers.length ? (
          <div className="flex gap-2 border-t pt-3">
            <NativeSelect value={sel} onChange={(e) => setSel(e.target.value)}><option value="">Convidar fornecedor…</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</NativeSelect>
            <Button disabled={!sel || pending} onClick={() => send(sel, suppliers.find((s) => s.id === sel)!.name)}>{pending ? <Loader2 className="animate-spin" /> : <Send />}</Button>
          </div>
        ) : <p className="border-t pt-3 text-xs text-muted">Todos os fornecedores ativos já foram convidados. <Link className="underline" href={`/app/${slug}/fornecedores`}>Cadastrar fornecedor</Link></p>)}
        {!editable && invited.length === 0 && <p className="text-xs text-muted">Adicione itens para convidar fornecedores.</p>}
      </div>
    </Card>
  );
}
