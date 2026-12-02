"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Check, Gift, Loader2, QrCode, Search, ShieldCheck, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardHeader, Field, Input } from "@/components/ui/primitives";
import { findCustomers, registerSale, requestRedemption, validateCode, type FoundCustomer } from "./actions";
import { formatCents, formatNumber, formatPhone, newIdempotencyKey } from "@/lib/utils";

type Reward = { id: string; name: string; points_cost: number; stock: number | null };

export function Counter({ orgId, slug, rewards, cashbackEnabled, maxCashbackPercent, readOnly, programActive }: {
  orgId: string; slug: string; rewards: Reward[]; cashbackEnabled: boolean; maxCashbackPercent: number; readOnly: boolean; programActive: boolean;
}) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<FoundCustomer[]>([]);
  const [customer, setCustomer] = useState<FoundCustomer | null>(null);
  const [searching, startSearch] = useTransition();
  const [key, setKey] = useState(() => newIdempotencyKey("sale"));
  const [state, action, pending] = useActionState(registerSale, null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (term.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(() => startSearch(async () => setResults(await findCustomers(orgId, term))), 250);
    return () => clearTimeout(t);
  }, [term, orgId]);

  useEffect(() => {
    if (!state) return;
    if (state.ok && state.data) {
      const r = state.data;
      toast.success(r.duplicate ? "Esta compra já havia sido lançada." : `Compra lançada: +${formatNumber(r.points)} pontos${r.cashback_cents ? ` e ${formatCents(r.cashback_cents)} de cashback` : ""}.`);
      formRef.current?.reset();
      setKey(newIdempotencyKey("sale"));
      if (customer) findCustomers(orgId, customer.phone ?? customer.email ?? customer.name).then((rs) => setCustomer(rs.find((x) => x.id === customer.id) ?? customer));
    } else if (!state.ok && !state.fieldErrors) toast.error(state.error);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);
  const disabled = readOnly || !programActive;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="grid gap-6 content-start">
        <Card>
          <CardHeader title="1. Identifique o cliente" description="Nome, telefone, e-mail ou código do cartão digital (QR)." />
          <div className="px-5 pb-5">
            {customer ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border bg-surface-2/50 p-3">
                <div>
                  <p className="font-medium">{customer.name}</p>
                  <p className="text-xs text-muted">{customer.phone ? formatPhone(customer.phone) : customer.email}</p>
                  <div className="mt-1.5 flex gap-1.5">
                    <Badge tone="lime"><Sparkles className="size-3" />{formatNumber(customer.points)} pontos</Badge>
                    {cashbackEnabled && <Badge tone="success">{formatCents(customer.cashback_cents)} cashback</Badge>}
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => { setCustomer(null); setTerm(""); }} aria-label="Trocar cliente"><X /></Button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted" />
                  <Input autoFocus value={term} onChange={(e) => setTerm(e.target.value)} className="pl-8 pr-8" placeholder="Buscar cliente" />
                  {searching && <Loader2 className="absolute right-2.5 top-2.5 size-4 animate-spin text-muted" />}
                  {!searching && <QrCode className="absolute right-2.5 top-2.5 size-4 text-muted" />}
                </div>
                {results.length > 0 && (
                  <ul className="mt-2 divide-y rounded-xl border">
                    {results.map((r) => (
                      <li key={r.id}>
                        <button className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-surface-2" onClick={() => { setCustomer(r); setResults([]); }}>
                          <span><span className="font-medium">{r.name}</span><span className="ml-2 text-xs text-muted">{r.phone ? formatPhone(r.phone) : r.email}</span></span>
                          <span className="text-xs text-muted tabular">{formatNumber(r.points)} pts</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {term.trim().length >= 2 && !searching && results.length === 0 && (
                  <p className="mt-2 text-sm text-muted">Nenhum cliente encontrado. <a className="underline" href={`/app/${slug}/clientes`}>Cadastrar</a></p>
                )}
              </>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="2. Lance a compra" description="Pontos e cashback são calculados pelo programa. Repetir o envio não duplica." />
          <form ref={formRef} action={action} className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
            <input type="hidden" name="org_id" value={orgId} /><input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="customer_id" value={customer?.id ?? ""} /><input type="hidden" name="idempotency_key" value={key} />
            <Field label="Valor da compra (R$)" error={fe("amount")}><Input name="amount" inputMode="decimal" placeholder="0,00" required disabled={disabled} /></Field>
            <Field label="Cupom (opcional)" error={fe("coupon")}><Input name="coupon" className="uppercase" disabled={disabled} /></Field>
            {cashbackEnabled && (
              <Field label="Usar cashback (R$)" hint={`Até ${maxCashbackPercent}% da compra`} error={fe("cashback")}>
                <Input name="cashback" inputMode="decimal" placeholder="0,00" disabled={disabled || !customer?.cashback_cents} />
              </Field>
            )}
            <Field label="Referência (nº do pedido/cupom fiscal)" error={fe("external_ref")}><Input name="external_ref" disabled={disabled} /></Field>
            {fe("customer_id") && <p className="text-xs text-danger sm:col-span-2">{fe("customer_id")}</p>}
            <div className="sm:col-span-2 flex justify-end">
              <Button size="lg" disabled={pending || !customer || disabled}>{pending && <Loader2 className="animate-spin" />}Lançar compra</Button>
            </div>
            {!programActive && <p className="sm:col-span-2 text-sm text-warning">O programa de fidelidade está pausado.</p>}
          </form>
        </Card>

        {customer && rewards.length > 0 && (
          <RedeemCard orgId={orgId} slug={slug} customer={customer} rewards={rewards} disabled={disabled}
            onDone={(pts) => setCustomer({ ...customer, points: customer.points - pts })} />
        )}
      </div>

      <ValidateCard orgId={orgId} disabled={readOnly} />
    </div>
  );
}

function RedeemCard({ orgId, slug, customer, rewards, disabled, onDone }: {
  orgId: string; slug: string; customer: FoundCustomer; rewards: Reward[]; disabled: boolean; onDone: (points: number) => void;
}) {
  const [pending, start] = useTransition();
  const [issued, setIssued] = useState<{ code: string; reward: string } | null>(null);
  return (
    <Card>
      <CardHeader title="Resgatar recompensa" description="Os pontos são debitados agora; o código vale uma única vez." />
      <div className="grid gap-2 px-5 pb-5">
        {issued && (
          <div className="rounded-xl bg-lime/50 dark:bg-lime/10 p-4 text-center">
            <p className="text-xs text-muted">Código de {issued.reward}</p>
            <p className="font-mono text-2xl font-semibold tracking-[0.2em]">{issued.code}</p>
          </div>
        )}
        {rewards.map((r) => {
          const can = customer.points >= r.points_cost && (r.stock == null || r.stock > 0);
          return (
            <div key={r.id} className="flex items-center justify-between rounded-xl border p-3">
              <div>
                <p className="text-sm font-medium">{r.name}</p>
                <p className="text-xs text-muted">{formatNumber(r.points_cost)} pontos{r.stock != null && ` · ${r.stock} em estoque`}</p>
              </div>
              <Button size="sm" variant={can ? "accent" : "outline"} disabled={!can || pending || disabled}
                onClick={() => start(async () => {
                  const res = await requestRedemption(orgId, slug, customer.id, r.id, newIdempotencyKey("redeem"));
                  if (res.ok && res.data) { setIssued({ code: res.data.code, reward: r.name }); onDone(r.points_cost); toast.success("Resgate gerado."); }
                  else if (!res.ok) toast.error(res.error);
                })}>
                <Gift />Resgatar
              </Button>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function ValidateCard({ orgId, disabled }: { orgId: string; disabled: boolean }) {
  const [code, setCode] = useState("");
  const [pending, start] = useTransition();
  const [last, setLast] = useState<{ reward: string; customer: string } | null>(null);
  return (
    <Card className="h-fit lg:sticky lg:top-20">
      <CardHeader title="Validar código de resgate" description="Confirme o benefício na entrega. Cada código só pode ser usado uma vez." />
      <form className="grid gap-3 px-5 pb-5" onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await validateCode(orgId, code);
          if (r.ok && r.data) { setLast(r.data); setCode(""); toast.success("Resgate validado."); }
          else if (!r.ok) { setLast(null); toast.error(r.error); }
        });
      }}>
        <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="EX.: 7F3A9C21" className="h-12 text-center font-mono text-lg tracking-[0.2em]" maxLength={10} disabled={disabled} />
        <Button disabled={pending || code.length < 6 || disabled}>{pending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}Validar</Button>
        {last && (
          <div className="flex items-start gap-2 rounded-xl bg-success/10 p-3 text-sm">
            <Check className="mt-0.5 size-4 text-success" />
            <span>Entregue <b>{last.reward}</b> para <b>{last.customer}</b>.</span>
          </div>
        )}
      </form>
    </Card>
  );
}
