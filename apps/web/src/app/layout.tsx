import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SHARED_CONTENT } from '@/constants/content';
import MainLayout from '@/layouts/main-layout/MainLayout';
import './globals.css';

export const metadata: Metadata = {
  title: SHARED_CONTENT.app.name,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <MainLayout>{children}</MainLayout>
      </body>
    </html>
  );
}
