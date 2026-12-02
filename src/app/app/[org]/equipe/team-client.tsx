"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Copy, Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input, NativeSelect } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlays";
import { inviteMember, revokeInvite, updateMember } from "./actions";

export const ROLES: [string, string][] = [
  ["org_admin", "Administrador"], ["manager", "Gestor"], ["finance", "Financeiro"], ["buyer", "Comprador"], ["seller", "Vendedor"],
  ["employee", "Funcionário"], ["sales_rep", "Representante comercial"], ["supplier_partner", "Fornecedor parceiro"],
];

export function InviteDialog({ orgId, slug, isAdmin }: { orgId: string; slug: string; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(inviteMember, null);
  useEffect(() => { if (state && !state.ok && !state.fieldErrors) toast.error(state.error); }, [state]);
  const link = state?.ok ? state.data : null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><UserPlus />Convidar</Button></DialogTrigger>
      <DialogContent title="Convidar para a equipe" description="O convite vale 7 dias e só pode ser aceito pelo e-mail informado.">
        {link ? (
          <div className="grid gap-3">
            <p className="text-sm">Convite criado. Envie este link para a pessoa — ele aparece <b>somente agora</b>:</p>
            <div className="flex gap-2"><Input readOnly value={link} className="font-mono text-xs" />
              <Button variant="outline" size="icon" onClick={() => { navigator.clipboard.writeText(link); toast.success("Link copiado"); }} aria-label="Copiar"><Copy /></Button></div>
            <p className="text-xs text-muted">Envio automático por e-mail será ativado quando o e-mail transacional for configurado.</p>
          </div>
        ) : (
          <form action={action} className="grid gap-4">
            <input type="hidden" name="org_id" value={orgId} /><input type="hidden" name="slug" value={slug} />
            <Field label="E-mail" error={state && !state.ok ? state.fieldErrors?.email : undefined}><Input name="email" type="email" required /></Field>
            <Field label="Papel"><NativeSelect name="role" defaultValue="employee">
              {ROLES.filter(([k]) => isAdmin || k !== "org_admin").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </NativeSelect></Field>
            <div className="flex justify-end"><Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}Gerar convite</Button></div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function MemberControls({ orgId, slug, userId, role, status, isSelf }: { orgId: string; slug: string; userId: string; role: string; status: string; isSelf: boolean }) {
  const [pending, start] = useTransition();
  const run = (r: string, s: "active" | "disabled") => start(async () => { const res = await updateMember(orgId, slug, userId, r, s); res.ok ? toast.success(res.message) : toast.error(res.error); });
  return (
    <div className="flex items-center justify-end gap-2">
      <NativeSelect value={role} disabled={pending} onChange={(e) => run(e.target.value, status as "active")} className="h-8 w-48 text-[13px]">
        {ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </NativeSelect>
      {!isSelf && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(role, status === "active" ? "disabled" : "active")}>
        {status === "active" ? "Desativar" : "Reativar"}</Button>}
    </div>
  );
}

export function RevokeInviteButton({ orgId, slug, id }: { orgId: string; slug: string; id: string }) {
  const [pending, start] = useTransition();
  return <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => { const r = await revokeInvite(orgId, slug, id); if (!r.ok) toast.error(r.error); })}>Revogar</Button>;
}
