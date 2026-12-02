"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/primitives";
import { setCampaignStatus } from "./actions";

export function CampaignStatusButtons({ orgId, slug, id, status }: { orgId: string; slug: string; id: string; status: string }) {
  const [pending, start] = useTransition();
  const go = (s: "active" | "paused" | "ended") => start(async () => { const r = await setCampaignStatus(orgId, slug, id, s); if (!r.ok) toast.error(r.error); });
  if (status === "ended") return null;
  return (
    <div className="flex justify-end gap-1">
      {status !== "active" && <Button size="sm" variant="outline" disabled={pending} onClick={() => go("active")}>Ativar</Button>}
      {status === "active" && <Button size="sm" variant="outline" disabled={pending} onClick={() => go("paused")}>Pausar</Button>}
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => go("ended")}>Encerrar</Button>
    </div>
  );
}
