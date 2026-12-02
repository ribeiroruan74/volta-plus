"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, NativeSelect, Textarea } from "@/components/ui/primitives";
import { commentRequest, updateRequest } from "../../_compras/actions";
import { RSTATUS } from "../../_compras/request-labels";

export function RequestControls({ orgId, slug, id, status, assignee, people }: { orgId: string; slug: string; id: string; status: string; assignee: string | null; people: [string, string][] }) {
  const [pending, start] = useTransition();
  const [comment, setComment] = useState("");
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { const r = await fn(); if (r.ok) router.refresh(); else toast.error(r.error); });
  return (
    <div className="mt-4 grid gap-4">
      <Field label="Alterar status"><NativeSelect value={status} disabled={pending} onChange={(e) => run(() => updateRequest(orgId, slug, id, { status: e.target.value }))}>
        {Object.entries(RSTATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</NativeSelect></Field>
      <Field label="Responsável"><NativeSelect value={assignee ?? ""} disabled={pending} onChange={(e) => run(() => updateRequest(orgId, slug, id, { assignee_id: e.target.value || null }))}>
        <option value="">Sem responsável</option>{people.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NativeSelect></Field>
      <Field label="Comentário"><Textarea value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
      <Button disabled={pending || comment.trim().length < 2} onClick={() => run(async () => { const r = await commentRequest(orgId, slug, id, comment); if (r.ok) setComment(""); return r; })}>
        {pending && <Loader2 className="animate-spin" />}Comentar</Button>
    </div>
  );
}
