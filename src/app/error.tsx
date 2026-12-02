"use client";

import { Button } from "@/components/ui/primitives";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-[60dvh] place-items-center p-6 text-center">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Algo deu errado</h1>
        <p className="mt-2 text-sm text-muted">O erro foi registrado{error.digest ? ` (código ${error.digest})` : ""}. Tente novamente.</p>
        <Button className="mt-6" onClick={reset}>Tentar novamente</Button>
      </div>
    </main>
  );
}
