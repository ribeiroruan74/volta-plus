"use client";

import { useState, useTransition } from "react";
import { Copy, Link2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, CardHeader, Input } from "@/components/ui/primitives";
import { catalogLink } from "../../_supply/actions";

export function PortalLink({ orgId, slug, accountId }: { orgId: string; slug: string; accountId: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader title={accountId ? "Portal de pedidos" : "Catálogo público"} description={accountId
        ? "Link exclusivo deste cliente para ver preços com o desconto dele e enviar pedidos. Gerar um novo link invalida o anterior."
        : "Vitrine do catálogo com preços de tabela, sem pedido. Gerar novo link invalida o anterior."} />
      <div className="grid gap-2 px-5 pb-5">
        {url && <div className="flex gap-2"><Input readOnly value={url} className="font-mono text-[11px]" />
          <Button variant="outline" size="icon" aria-label="Copiar" onClick={() => { navigator.clipboard.writeText(url); toast.success("Link copiado"); }}><Copy /></Button></div>}
        <Button variant="outline" disabled={pending} onClick={() => start(async () => {
          const r = await catalogLink(orgId, slug, accountId);
          if (r.ok && r.data) setUrl(r.data); else if (!r.ok) toast.error(r.error);
        })}>{pending ? <Loader2 className="animate-spin" /> : <Link2 />}{url ? "Gerar novo link" : "Gerar link"}</Button>
      </div>
    </Card>
  );
}
