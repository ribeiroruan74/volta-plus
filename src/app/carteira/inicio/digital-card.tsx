"use client";

import { QRCodeSVG } from "qrcode.react";
import { LogoMark } from "@/components/brand/logo";

export function DigitalCard({ name, code }: { name: string; code: string }) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-forest p-5 text-offwhite shadow-xl">
      <svg className="absolute -right-16 -top-16 size-64 opacity-10" viewBox="0 0 32 32" aria-hidden>
        <path d="M22.05 14.43 A7.5 7.5 0 1 1 14.35 9.53" fill="none" stroke="#C5FA8A" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <div className="relative flex items-start justify-between">
        <div>
          <LogoMark variant="inverse" className="size-8" />
          <p className="mt-6 text-xs uppercase tracking-widest text-offwhite/60">Cartão digital</p>
          <p className="mt-1 text-lg font-semibold">{name}</p>
          <p className="mt-3 font-mono text-sm tracking-[0.25em] text-lime">{code.match(/.{1,5}/g)?.join(" ")}</p>
        </div>
        <div className="rounded-2xl bg-white p-2.5">
          <QRCodeSVG value={code} size={104} fgColor="#14251D" bgColor="#FFFFFF" level="M" />
        </div>
      </div>
      <p className="relative mt-4 text-[11px] text-offwhite/60">Mostre no caixa para acumular e resgatar. Só funciona nas lojas em que você participa.</p>
    </div>
  );
}
