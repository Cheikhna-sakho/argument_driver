'use client';

import type { ConversationDto, TurnResponseDto } from '@app/shared';
import { useEffect, useState } from 'react';
import conversationsApi from '@/api/conversations.api';
import { ApiError } from '@/config/apiClient';
import { interpolate } from '@/utils/content';
import { recentFrom, rememberConversation } from '@/utils/recentConversations';
import { CONVERSATION_CONTENT } from './content';
import { changedPremiseIds } from './premises';

const content = CONVERSATION_CONTENT.errors;

// Two failures of a turn get their own text: they tell the person what to do next.
function sendErrorMessage(error: unknown): string {
  const { status, message } = error as ApiError;
  if (status === 409) return content.conflict;
  if (status === 502) return interpolate(content.modelFailed, { detail: message });
  return message;
}

// A conversation and its turns: loading, the reply being written, sending it, and what the
// last turn changed (premises to highlight, contradiction raised).
export function useConversation(id: string) {
  const [conversation, setConversation] = useState<ConversationDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  // Message being sent: shown at once, before the API has answered
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [lastTurn, setLastTurn] = useState<TurnResponseDto['turn'] | null>(null);
  const [changedIds, setChangedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    conversationsApi
      .getOne(id)
      .then((loaded) => {
        setConversation(loaded);
        rememberConversation(recentFrom(loaded));
      })
      .catch((e) => setLoadError((e as Error).message));
  }, [id]);

  async function send() {
    const text = draft.trim();
    if (!text || pendingText !== null || !conversation) return;
    setPendingText(text);
    setDraft('');
    setSendError(null);
    try {
      const response = await conversationsApi.postMessage(id, { content: text });
      setChangedIds(changedPremiseIds(conversation.premises, response.conversation.premises));
      setConversation(response.conversation);
      setLastTurn(response.turn);
      rememberConversation(recentFrom(response.conversation));
    } catch (e) {
      // Nothing was saved by the API: the text goes back to the person
      setDraft(text);
      setSendError(sendErrorMessage(e));
    } finally {
      setPendingText(null);
    }
  }

  return { conversation, loadError, draft, setDraft, pendingText, sendError, lastTurn, changedIds, send };
}
