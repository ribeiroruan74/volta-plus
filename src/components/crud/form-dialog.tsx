"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input, NativeSelect, Textarea } from "@/components/ui/primitives";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlays";
import type { ActionResult } from "@/lib/actions";

/** Campo declarativo para formulários de cadastro simples. */
export type FieldDef = {
  name: string; label: string; type?: "text" | "email" | "number" | "date" | "textarea" | "select" | "money" | "checkbox";
  required?: boolean; placeholder?: string; hint?: string; options?: [string, string][]; full?: boolean; defaultValue?: string | number | boolean | null; step?: string;
};

export function FormDialog({ title, description, trigger, fields, action, hidden, submitLabel = "Salvar", redirectTo }: {
  title: string; description?: string; trigger: React.ReactNode; fields: FieldDef[];
  action: (prev: ActionResult<string> | null, fd: FormData) => Promise<ActionResult<string>>;
  hidden?: Record<string, string>; submitLabel?: string; redirectTo?: (id: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) {
      if (state.message) toast.success(state.message);
      setOpen(false);
      if (redirectTo && state.data) router.push(redirectTo(state.data));
    } else if (state && !state.ok && !state.fieldErrors) toast.error(state.error);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={title} description={description} className="max-w-xl">
        <form action={formAction} className="grid gap-4 sm:grid-cols-2">
          {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          {fields.map((f) => {
            const dv = f.defaultValue == null ? undefined : String(f.defaultValue);
            const cls = f.full || f.type === "textarea" ? "sm:col-span-2" : "";
            if (f.type === "checkbox") return (
              <label key={f.name} className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" name={f.name} defaultChecked={Boolean(f.defaultValue)} className="accent-forest" />{f.label}
              </label>
            );
            return (
              <Field key={f.name} label={f.label} error={fe(f.name)} hint={f.hint} className={cls}>
                {f.type === "textarea" ? <Textarea name={f.name} defaultValue={dv} placeholder={f.placeholder} required={f.required} />
                  : f.type === "select" ? <NativeSelect name={f.name} defaultValue={dv} required={f.required}>{f.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NativeSelect>
                  : <Input name={f.name} type={f.type === "money" ? "text" : f.type ?? "text"} inputMode={f.type === "money" ? "decimal" : undefined} step={f.step}
                      defaultValue={dv} placeholder={f.placeholder ?? (f.type === "money" ? "0,00" : undefined)} required={f.required} />}
              </Field>
            );
          })}
          <div className="flex justify-end sm:col-span-2"><Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}{submitLabel}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
