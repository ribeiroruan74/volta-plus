"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Input } from "@/components/ui/primitives";
import { setOrderStatus } from "../_supply/actions";

export function OrderActions({ slug, id, status, canApprove }: { slug: string; id: string; status: string; canApprove: boolean }) {
  const [pending, start] = useTransition();
  const [reject, setReject] = useState(false);
  const [note, setNote] = useState("");
  const router = useRouter();
  const go = (s: string, n?: string, override = false) => start(async () => {
    const r = await setOrderStatus(slug, id, s, n, override);
    if (r.ok) { toast.success(r.message); router.refresh(); }
    else if (r.error.startsWith("Limite comercial")) {
      toast.error(r.error, { action: { label: "Aprovar mesmo assim", onClick: () => go("approved", "Aprovado acima do limite", true) } });
    } else toast.error(r.error);
  });
  if (!canApprove) return null;
  if (reject) return (
    <div className="flex gap-1"><Input className="h-8 w-44 text-xs" placeholder="Motivo" value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
      <Button size="sm" variant="danger" disabled={pending || note.length < 3} onClick={() => go("rejected", note)}>Recusar</Button>
      <Button size="sm" variant="ghost" onClick={() => setReject(false)}>×</Button></div>
  );
  return (
    <div className="flex justify-end gap-1">
      {pending && <Loader2 className="size-4 animate-spin self-center text-muted" />}
      {status === "submitted" && <><Button size="sm" variant="accent" disabled={pending} onClick={() => go("approved")}>Aprovar</Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setReject(true)}>Recusar</Button></>}
      {status === "approved" && <><Button size="sm" variant="outline" disabled={pending} onClick={() => go("delivered")}>Entregue</Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => go("canceled", "Cancelado")}>Cancelar</Button></>}
    </div>
  );
}
