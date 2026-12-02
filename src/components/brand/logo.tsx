import { cn } from "@/lib/utils";

/**
 * Símbolo VOLTA+: um laço aberto (retorno, recorrência, movimento)
 * cujo vão é ocupado pelo "+" (crescimento, conexão).
 */
export function LogoMark({
  className,
  variant = "default",
}: {
  className?: string;
  variant?: "default" | "inverse" | "mono-dark" | "mono-light";
}) {
  if (variant === "default") {
    // Adapta ao tema: verde-floresta no claro, lime no escuro
    return (
      <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} aria-hidden="true">
        <rect width="32" height="32" rx="9" className="fill-[#14251D] dark:fill-[#C5FA8A]" />
        <path d="M22.05 14.43 A7.5 7.5 0 1 1 14.35 9.53" fill="none" className="stroke-[#C5FA8A] dark:stroke-[#14251D]" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M23 6.2v5.6M20.2 9h5.6" className="stroke-[#C5FA8A] dark:stroke-[#14251D]" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }
  const bg = { default: "#14251D", inverse: "#C5FA8A", "mono-dark": "#14251D", "mono-light": "#FFFFFF" }[variant];
  const fg = { default: "#C5FA8A", inverse: "#14251D", "mono-dark": "#FFFFFF", "mono-light": "#14251D" }[variant];
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill={bg} />
      <path
        d="M22.05 14.43 A7.5 7.5 0 1 1 14.35 9.53"
        fill="none"
        stroke={fg}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path d="M23 6.2v5.6M20.2 9h5.6" stroke={fg} strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({
  className,
  variant = "default",
  showMark = true,
}: {
  className?: string;
  variant?: "default" | "inverse" | "mono-dark" | "mono-light";
  showMark?: boolean;
}) {
  const plus = variant === "default" ? "text-[#7bbf3a] dark:text-lime" : "";
  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)} aria-label="VOLTA+">
      {showMark && <LogoMark variant={variant} className="size-7" />}
      <span className="text-[19px] font-semibold tracking-[-0.045em] leading-none">
        volta<span className={plus}>+</span>
      </span>
    </span>
  );
}
