'use client';

import type { ConversationDto } from '@app/shared';
import { useEffect, useState } from 'react';
import conversationsApi from '@/api/conversations.api';

// The conversation whose coherence report is shown. The report itself is computed by the API.
export function useReport(id: string) {
  const [conversation, setConversation] = useState<ConversationDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    conversationsApi
      .getOne(id)
      .then(setConversation)
      .catch((e) => setError((e as Error).message));
  }, [id]);

  return { conversation, error };
}
