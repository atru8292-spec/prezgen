import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PrezGen — AI генератор презентаций",
  description: "Презентации с дизайнерским AI-арт-директором и Nano Banana",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,600;1,9..144,500&family=DM+Sans:wght@400;500;600;700;800&family=DM+Mono&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
