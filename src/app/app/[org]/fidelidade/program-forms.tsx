"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input, NativeSelect, Textarea } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlays";
import { createProgram, saveProgram, saveReward, saveRule, toggleRule } from "./actions";
import type { ActionResult } from "@/lib/actions";

function useToastResult(state: ActionResult | null, onOk?: () => void) {
  useEffect(() => {
    if (state?.ok) { if (state.message) toast.success(state.message); onOk?.(); }
    else if (state && !state.ok && !state.fieldErrors) toast.error(state.error);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
}
const fe = (s: ActionResult | null, k: string) => (s && !s.ok ? s.fieldErrors?.[k] : undefined);
const reais = (c: number) => (c / 100).toFixed(2).replace(".", ",");

type Program = Record<string, unknown> & { id: string; name: string; is_active: boolean };

export function CreateProgramButton({ orgId, slug }: { orgId: string; slug: string }) {
  const [pending, start] = useTransition();
  return <Button disabled={pending} onClick={() => start(async () => { const r = await createProgram(orgId, slug); if (!r.ok) toast.error(r.error); })}>
    {pending && <Loader2 className="animate-spin" />}Criar programa</Button>;
}

export function ProgramForm({ orgId, slug, program, canManage, hasCashback, hasReferrals }: {
  orgId: string; slug: string; programId: string; program: Program; canManage: boolean; hasCashback: boolean; hasReferrals: boolean;
}) {
  const [state, action, pending] = useActionState(saveProgram, null);
  useToastResult(state);
  const p = program as Record<string, number | string | boolean | null>;
  return (
    <form action={action} className="grid gap-6">
      <input type="hidden" name="org_id" value={orgId} /><input type="hidden" name="slug" value={slug} />
      <fieldset disabled={!canManage} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome do programa" error={fe(state, "name")} className="sm:col-span-2"><Input name="name" defaultValue={String(p.name)} /></Field>
        <Field label="Pontos por R$ 1 gasto" error={fe(state, "points_per_real")}><Input name="points_per_real" type="number" step="0.01" min={0} defaultValue={String(p.points_per_real)} /></Field>
        <Field label="Validade dos pontos (dias)" hint="Vazio = não expiram" error={fe(state, "points_expiry_days")}><Input name="points_expiry_days" type="number" min={30} defaultValue={p.points_expiry_days == null ? "" : String(p.points_expiry_days)} /></Field>
        <Field label="Mínimo de pontos para resgate" error={fe(state, "min_redeem_points")}><Input name="min_redeem_points" type="number" min={1} defaultValue={String(p.min_redeem_points)} /></Field>
        <Field label="Validade do código de resgate (horas)" error={fe(state, "redemption_ttl_hours")}><Input name="redemption_ttl_hours" type="number" min={1} max={720} defaultValue={String(p.redemption_ttl_hours)} /></Field>
        <Field label="Cliente VIP a partir de (R$ gastos)" error={fe(state, "vip_min_spent")}><Input name="vip_min_spent" inputMode="decimal" defaultValue={reais(Number(p.vip_min_spent_cents))} /></Field>
      </fieldset>

      {hasCashback ? (
        <fieldset disabled={!canManage} className="grid gap-4 sm:grid-cols-3 border-t pt-5">
          <legend className="text-[13px] font-semibold mb-3">Cashback</legend>
          <Field label="% de cashback" hint="0 desativa" error={fe(state, "cashback_percent")}><Input name="cashback_percent" type="number" step="0.5" min={0} max={50} defaultValue={String(p.cashback_percent)} /></Field>
          <Field label="Validade (dias)" error={fe(state, "cashback_expiry_days")}><Input name="cashback_expiry_days" type="number" min={7} defaultValue={p.cashback_expiry_days == null ? "" : String(p.cashback_expiry_days)} /></Field>
          <Field label="Uso máx. por compra (%)" error={fe(state, "cashback_max_use_percent")}><Input name="cashback_max_use_percent" type="number" min={0} max={100} defaultValue={String(p.cashback_max_use_percent)} /></Field>
        </fieldset>
      ) : <input type="hidden" name="cashback_max_use_percent" value={String(p.cashback_max_use_percent)} />}

      {hasReferrals && (
        <fieldset disabled={!canManage} className="grid gap-4 sm:grid-cols-3 border-t pt-5">
          <legend className="text-[13px] font-semibold mb-3">Indique e ganhe</legend>
          <Field label="Pontos para quem indica"><Input name="referral_referrer_points" type="number" min={0} defaultValue={String(p.referral_referrer_points)} /></Field>
          <Field label="Pontos para o indicado"><Input name="referral_referred_points" type="number" min={0} defaultValue={String(p.referral_referred_points)} /></Field>
          <Field label="Compra mínima (R$)" hint="1ª compra que qualifica"><Input name="referral_min_purchase" inputMode="decimal" defaultValue={reais(Number(p.referral_min_purchase_cents))} /></Field>
        </fieldset>
      )}

      <div className="flex items-center justify-between border-t pt-5">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_active" defaultChecked={Boolean(p.is_active)} disabled={!canManage} className="accent-forest" />Programa ativo
        </label>
        {canManage && <Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}Salvar</Button>}
      </div>
    </form>
  );
}

type Reward = { id: string; name: string; description: string; points_cost: number; stock: number | null; is_active: boolean };

export function RewardDialog({ orgId, slug, programId, reward }: { orgId: string; slug: string; programId: string; reward?: Reward }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(saveReward, null);
  useToastResult(state, () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{reward ? <Button variant="ghost" size="icon" aria-label="Editar"><Pencil /></Button> : <Button size="sm" variant="outline"><Plus />Nova</Button>}</DialogTrigger>
      <DialogContent title={reward ? "Editar recompensa" : "Nova recompensa"}>
        <form action={action} className="grid gap-4">
          <input type="hidden" name="org_id" value={orgId} /><input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="program_id" value={programId} /><input type="hidden" name="id" value={reward?.id ?? ""} />
          <Field label="Nome" error={fe(state, "name")}><Input name="name" defaultValue={reward?.name} required /></Field>
          <Field label="Descrição"><Textarea name="description" defaultValue={reward?.description} /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Custo em pontos" error={fe(state, "points_cost")}><Input name="points_cost" type="number" min={1} defaultValue={reward?.points_cost} required /></Field>
            <Field label="Estoque" hint="Vazio = ilimitado"><Input name="stock" type="number" min={0} defaultValue={reward?.stock ?? ""} /></Field>
          </div>
          {reward && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={reward.is_active} className="accent-forest" />Disponível para resgate</label>}
          <div className="flex justify-end"><Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}Salvar</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RuleDialog({ orgId, slug, programId }: { orgId: string; slug: string; programId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(saveRule, null);
  useToastResult(state, () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><Plus />Nova</Button></DialogTrigger>
      <DialogContent title="Nova regra de acúmulo">
        <form action={action} className="grid gap-4">
          <input type="hidden" name="org_id" value={orgId} /><input type="hidden" name="slug" value={slug} /><input type="hidden" name="program_id" value={programId} />
          <Field label="Nome" error={fe(state, "name")}><Input name="name" placeholder="Terça em dobro" required /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Tipo"><NativeSelect name="kind"><option value="multiplier">Multiplicador</option><option value="bonus_points">Bônus fixo de pontos</option></NativeSelect></Field>
            <Field label="Valor" hint="Ex.: 2 = pontos em dobro" error={fe(state, "value")}><Input name="value" type="number" step="0.1" min={0} required /></Field>
            <Field label="Compra mínima (R$)"><Input name="min_amount" inputMode="decimal" placeholder="0,00" /></Field>
            <Field label="Válida até"><Input name="valid_until" type="date" /></Field>
          </div>
          <div>
            <p className="text-[13px] font-medium mb-2">Dias da semana <span className="font-normal text-muted">(nenhum = todos)</span></p>
            <div className="flex flex-wrap gap-2">
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d, i) => (
                <label key={d} className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm has-[:checked]:border-forest has-[:checked]:bg-lime/40 dark:has-[:checked]:border-lime dark:has-[:checked]:bg-lime/10">
                  <input type="checkbox" name="weekdays" value={i} className="sr-only" />{d}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end"><Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}Criar regra</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RuleToggle({ orgId, slug, id, active }: { orgId: string; slug: string; id: string; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} role="switch" aria-checked={active} aria-label="Ativar regra"
      onClick={() => start(async () => { const r = await toggleRule(orgId, slug, id, !active); if (!r.ok) toast.error(r.error); })}
      className={`relative h-5 w-9 rounded-full transition-colors ${active ? "bg-forest dark:bg-lime" : "bg-border"}`}>
      <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${active ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}
