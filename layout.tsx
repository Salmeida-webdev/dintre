import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dintre · Jornada do colaborador",
  description: "Gestão de RH, admissão, onboarding, solicitações e desligamento em um único espaço.",
  metadataBase: new URL("https://dintre-jornada-colaborador.boundlessanchovy32.chatgpt.site"),
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
