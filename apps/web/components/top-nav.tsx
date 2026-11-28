'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { lastConversationId } from '../lib/recent';

export function TopNav() {
  const pathname = usePathname();
  // localStorage n'existe que dans le navigateur : lecture après le premier rendu
  const [lastId, setLastId] = useState<string | null>(null);
  useEffect(() => setLastId(lastConversationId()), [pathname]);

  const conversationId = pathname.match(/^\/c\/([^/]+)/)?.[1] ?? lastId;
  const links = [
    { href: '/', label: 'Sujets', active: pathname === '/' },
    {
      href: conversationId ? `/c/${conversationId}` : null,
      label: 'Conversation',
      active: /^\/c\/[^/]+$/.test(pathname),
    },
    {
      href: conversationId ? `/c/${conversationId}/bilan` : null,
      label: 'Bilan',
      active: /^\/c\/[^/]+\/bilan$/.test(pathname),
    },
  ];

  return (
    <header className="topnav">
      <Link href="/" className="brand">
        Moteur d&apos;arguments
      </Link>
      <nav>
        {links.map((l) =>
          l.href ? (
            <Link key={l.label} href={l.href} className={l.active ? 'navlink active' : 'navlink'}>
              {l.label}
            </Link>
          ) : (
            <span key={l.label} className="navlink disabled" title="Aucune conversation pour l'instant">
              {l.label}
            </span>
          ),
        )}
      </nav>
    </header>
  );
}
