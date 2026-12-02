"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/primitives";
import type { ActionResult } from "@/lib/actions";

/** Botão que executa uma server action e mostra o resultado. */
export function ActionButton({ action, children, variant = "outline", size = "sm", confirm, redirectTo, disabled }: {
  action: () => Promise<ActionResult<string | unknown>>; children: React.ReactNode;
  variant?: "default" | "outline" | "ghost" | "accent" | "danger"; size?: "sm" | "default"; confirm?: string;
  redirectTo?: (data: unknown) => string; disabled?: boolean;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button variant={variant} size={size} disabled={pending || disabled} onClick={() => {
      if (confirm && !window.confirm(confirm)) return;
      start(async () => {
        const r = await action();
        if (r.ok) { if (r.message) toast.success(r.message); if (redirectTo) router.push(redirectTo(r.data)); else router.refresh(); }
        else toast.error(r.error);
      });
    }}>{pending && <Loader2 className="animate-spin" />}{children}</Button>
  );
}
