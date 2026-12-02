import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "VOLTA+ — Quem compra economiza. Quem vende fideliza. Quem fabrica cresce.", template: "%s · VOLTA+" },
  description: "Ecossistema de relacionamento, recompensas, compras e inteligência comercial para empresas, distribuidores e indústrias.",
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F5F6F0" }, { media: "(prefers-color-scheme: dark)", color: "#0C1611" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
