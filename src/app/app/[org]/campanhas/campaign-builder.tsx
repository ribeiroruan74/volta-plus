"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Loader2, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input, NativeSelect, Textarea } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlays";
import { audienceCount, createCampaign } from "./actions";

const KINDS = [
  ["repurchase", "Recompra"], ["birthday", "Aniversário"], ["reactivation", "Reativação"],
  ["referral", "Indicação"], ["seasonal", "Data especial"], ["custom", "Personalizada"],
] as const;
const SEGMENTS = [
  ["all", "Todos os clientes"], ["birthday_month", "Aniversariantes do mês"], ["new", "Novos"], ["recurring", "Recorrentes"],
  ["vip", "VIP"], ["at_risk", "Em risco"], ["inactive", "Inativos"], ["high_ticket", "Alto ticket"],
] as const;

export function CampaignBuilder({ orgId, slug }: { orgId: string; slug: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createCampaign, null);
  const [segment, setSegment] = useState("all");
  const [benefit, setBenefit] = useState("percent");
  const [aud, setAud] = useState<{ all: number; consented: number } | null>(null);
  const [, start] = useTransition();
  useEffect(() => { if (open) start(async () => setAud(await audienceCount(orgId, segment))); }, [segment, open, orgId]);
  useEffect(() => {
    if (state?.ok) { toast.success(state.message); setOpen(false); }
    else if (state && !state.ok && !state.fieldErrors) toast.error(state.error);
  }, [state]);
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus />Nova campanha</Button></DialogTrigger>
      <DialogContent title="Nova campanha" className="max-w-2xl" description="Defina público, benefício e regras. O benefício é aplicado no balcão pelo código promocional.">
        <form action={action} className="grid gap-5">
          <input type="hidden" name="org_id" value={orgId} /><input type="hidden" name="slug" value={slug} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome" error={fe("name")} className="sm:col-span-2"><Input name="name" required placeholder="Volta em dezembro" /></Field>
            <Field label="Tipo"><NativeSelect name="kind">{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</NativeSelect></Field>
            <Field label="Público-alvo">
              <NativeSelect name="segment" value={segment} onChange={(e) => setSegment(e.target.value)}>{SEGMENTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</NativeSelect>
            </Field>
            {aud && (
              <p className="sm:col-span-2 -mt-2 flex items-center gap-1.5 text-xs text-muted">
                <Users className="size-3.5" />{aud.all} clientes no público · {aud.consented} aceitam comunicações de marketing (LGPD)
              </p>
            )}
            <Field label="Descrição" className="sm:col-span-2"><Textarea name="description" /></Field>
            <Field label="Início"><Input name="starts_at" type="date" /></Field>
            <Field label="Fim" error={fe("ends_at")}><Input name="ends_at" type="date" /></Field>
          </div>
          <div className="grid gap-4 border-t pt-5 sm:grid-cols-3">
            <Field label="Benefício">
              <NativeSelect name="benefit_type" value={benefit} onChange={(e) => setBenefit(e.target.value)}>
                <option value="percent">% de desconto</option><option value="fixed">R$ de desconto</option>
                <option value="bonus_points">Pontos extras</option><option value="none">Sem benefício (só relacionamento)</option>
              </NativeSelect>
            </Field>
            {benefit !== "none" && <>
              <Field label={benefit === "percent" ? "Percentual" : benefit === "fixed" ? "Valor (R$)" : "Pontos"} error={fe("benefit_value")}>
                <Input name="benefit_value" inputMode="decimal" required />
              </Field>
              <Field label="Código promocional" error={fe("promo_code")}><Input name="promo_code" className="uppercase" placeholder="VOLTA10" required /></Field>
              <Field label="Compra mínima (R$)"><Input name="min_purchase" inputMode="decimal" placeholder="0,00" /></Field>
              <Field label="Limite total de usos" hint="Vazio = sem limite"><Input name="usage_limit" type="number" min={1} /></Field>
              <Field label="Usos por cliente"><Input name="per_customer" type="number" min={1} defaultValue={1} /></Field>
            </>}
          </div>
          <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">
            Envio automático por WhatsApp/e-mail depende de integração ainda não configurada. Por enquanto, divulgue o código pelos seus canais.
          </p>
          <div className="flex justify-end gap-2">
            <Button name="status" value="draft" variant="outline" disabled={pending}>Salvar rascunho</Button>
            <Button name="status" value="active" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Ativar campanha</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
