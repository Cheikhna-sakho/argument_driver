import type { ReactNode } from 'react';
import './globals.css';

export const metadata = {
  title: "Moteur d'arguments",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
