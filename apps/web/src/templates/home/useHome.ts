'use client';

import type { EvalReferenceDto, ModuleSummaryDto } from '@app/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import conversationsApi from '@/api/conversations.api';
import evalsApi from '@/api/evals.api';
import modulesApi from '@/api/modules.api';
import { ROUTES } from '@/constants/routes';
import { loadRecent, type RecentConversation, recentFrom, rememberConversation } from '@/utils/recentConversations';

// Data of the home screen (active module, eval reference, recent conversations) and the
// creation of a conversation.
export function useHome() {
  const router = useRouter();
  const [recent, setRecent] = useState<RecentConversation[]>([]);
  const [activeModule, setActiveModule] = useState<ModuleSummaryDto | null>(null);
  const [reference, setReference] = useState<EvalReferenceDto | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // localStorage only exists in the browser: read after the first render
    setRecent(loadRecent());
    // Without the API the screen keeps its fallback texts: no error to show here
    modulesApi.getCurrent().then(setActiveModule).catch(() => setActiveModule(null));
    // Without a complete run (or without the API), no reference is shown
    evalsApi.getReference().then(setReference).catch(() => setReference(null));
  }, []);

  async function create() {
    setCreating(true);
    setError(null);
    try {
      const conversation = await conversationsApi.create();
      rememberConversation(recentFrom(conversation));
      router.push(ROUTES.conversation(conversation.id));
    } catch (e) {
      setError((e as Error).message);
      setCreating(false);
    }
  }

  return { recent, activeModule, reference, creating, error, create };
}
