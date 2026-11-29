'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { SHARED_CONTENT } from '@/constants/content';
import { ROUTES } from '@/constants/routes';
import styles from './main-layout.module.css';
import { useNavLinks } from './useNavLinks';

const content = SHARED_CONTENT;

// Page layout shared by every screen: the top bar, then the screen.
export default function MainLayout({ children }: { children: ReactNode }) {
  const links = useNavLinks();

  return (
    <>
      <header className={styles.header}>
        <Link href={ROUTES.home} className={styles.brand}>
          {content.app.name}
        </Link>
        <nav className={styles.nav}>
          {links.map((link) =>
            link.href ? (
              <Link key={link.label} href={link.href} className={link.active ? styles.activeLink : styles.link}>
                {link.label}
              </Link>
            ) : (
              <span key={link.label} className={styles.disabledLink} title={content.nav.noConversation}>
                {link.label}
              </span>
            ),
          )}
        </nav>
      </header>
      {children}
    </>
  );
}
