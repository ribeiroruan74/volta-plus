import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" className="w-fit"><Logo /></Link>
        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-[380px] animate-rise">{children}</div>
        </div>
        <p className="text-xs text-muted">© {new Date().getFullYear()} VOLTA+</p>
      </div>
      <div className="relative hidden overflow-hidden bg-forest text-offwhite lg:flex lg:flex-col lg:justify-end p-14">
        <svg className="absolute -right-24 -top-24 size-[560px] opacity-[0.12]" viewBox="0 0 32 32" aria-hidden>
          <path d="M22.05 14.43 A7.5 7.5 0 1 1 14.35 9.53" fill="none" stroke="#C5FA8A" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M23 6.2v5.6M20.2 9h5.6" stroke="#C5FA8A" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
        <p className="relative text-[34px] font-semibold leading-[1.1] tracking-[-0.035em] max-w-md">
          Quem compra <span className="text-lime">economiza</span>.<br />
          Quem vende <span className="text-lime">fideliza</span>.<br />
          Quem fabrica <span className="text-lime">cresce</span>.
        </p>
        <p className="relative mt-5 max-w-md text-sm text-offwhite/60">
          Relacionamento, recompensas, compras e inteligência comercial num só ecossistema — para lojas, distribuidores e indústrias.
        </p>
      </div>
    </div>
  );
}
