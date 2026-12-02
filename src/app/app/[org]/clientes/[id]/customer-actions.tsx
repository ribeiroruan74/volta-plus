"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, SlidersHorizontal, UserX } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogTrigger, DialogClose } from "@/components/ui/overlays";
import { adjustPoints, anonymizeCustomer } from "../actions";

export function AdjustPointsDialog({ orgId, slug, customerId }: { orgId: string; slug: string; customerId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(adjustPoints, null);
  useEffect(() => {
    if (state?.ok) { toast.success(state.message); setOpen(false); }
    else if (state && !state.ok && !state.fieldErrors) toast.error(state.error);
  }, [state]);
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline"><SlidersHorizontal />Ajustar pontos</Button></DialogTrigger>
      <DialogContent title="Ajuste manual de pontos" description="Fica registrado no extrato e na auditoria, com seu nome e o motivo.">
        <form action={action} className="grid gap-4">
          <input type="hidden" name="org_id" value={orgId} /><input type="hidden" name="slug" value={slug} /><input type="hidden" name="customer_id" value={customerId} />
          <Field label="Pontos" hint="Use valor negativo para debitar" error={fe("points")}><Input name="points" type="number" step={1} required /></Field>
          <Field label="Motivo" error={fe("reason")}><Input name="reason" required placeholder="Ex.: compra lançada em duplicidade em 12/11" /></Field>
          <div className="flex justify-end"><Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}Registrar ajuste</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AnonymizeButton({ orgId, slug, customerId }: { orgId: string; slug: string; customerId: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="ghost" className="text-danger"><UserX />Anonimizar</Button></DialogTrigger>
      <DialogContent title="Anonimizar cliente?" description="Atende a pedidos de exclusão (LGPD). Nome, contato, aniversário e observações são apagados de forma definitiva. O histórico de pontos e compras fica, sem identificação.">
        <div className="flex justify-end gap-2">
          <DialogClose asChild><Button variant="outline">Cancelar</Button></DialogClose>
          <Button variant="danger" disabled={pending} onClick={() => start(async () => {
            const r = await anonymizeCustomer(orgId, slug, customerId);
            if (r.ok) { toast.success(r.message); router.push(`/app/${slug}/clientes`); } else toast.error(r.error);
          })}>{pending && <Loader2 className="animate-spin" />}Anonimizar definitivamente</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
