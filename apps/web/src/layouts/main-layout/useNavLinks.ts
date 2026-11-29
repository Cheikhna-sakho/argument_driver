'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SHARED_CONTENT } from '@/constants/content';
import { ROUTE_PATTERNS, ROUTES } from '@/constants/routes';
import { lastConversationId } from '@/utils/recentConversations';

const content = SHARED_CONTENT.nav;

// Links of the top bar. "Conversation" and "Bilan" point to the conversation on screen,
// otherwise to the last one opened in this browser; without any, they have no target.
export function useNavLinks() {
  const pathname = usePathname();
  // localStorage only exists in the browser: read after the first render
  const [lastId, setLastId] = useState<string | null>(null);
  useEffect(() => setLastId(lastConversationId()), [pathname]);

  const conversationId = pathname.match(ROUTE_PATTERNS.conversationId)?.[1] ?? lastId;
  return [
    { label: content.subjects, href: ROUTES.home, active: pathname === ROUTES.home },
    {
      label: content.conversation,
      href: conversationId ? ROUTES.conversation(conversationId) : null,
      active: ROUTE_PATTERNS.conversation.test(pathname),
    },
    {
      label: content.report,
      href: conversationId ? ROUTES.report(conversationId) : null,
      active: ROUTE_PATTERNS.report.test(pathname),
    },
  ];
}
