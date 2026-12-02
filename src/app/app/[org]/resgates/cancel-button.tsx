"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { cancelRedemption } from "./actions";

export function CancelRedemptionButton({ orgId, slug, id }: { orgId: string; slug: string; id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="ghost" disabled={pending}
      onClick={() => start(async () => { const r = await cancelRedemption(orgId, slug, id); r.ok ? toast.success(r.message) : toast.error(r.error); })}>
      {pending && <Loader2 className="animate-spin" />}Cancelar
    </Button>
  );
}
