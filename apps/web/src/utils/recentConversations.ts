// Recent conversations, kept in the browser (no list endpoint in V1).
import type { ConversationDto } from '@app/shared';
import { RECENT_CONVERSATIONS_KEY, RECENT_CONVERSATIONS_MAX } from '@/constants/storage';

export interface RecentConversation {
  id: string;
  title?: string;
  createdAt: string;
  updatedAt?: string;
  // Start of the person's first message; empty until they send one
  preview: string;
  stepIndex?: number;
  stepTotal?: number;
  finished?: boolean;
}

const PREVIEW_MAX_LENGTH = 80; // characters

export function loadRecent(): RecentConversation[] {
  try {
    const raw = localStorage.getItem(RECENT_CONVERSATIONS_KEY);
    return raw ? (JSON.parse(raw) as RecentConversation[]) : [];
  } catch {
    // Storage unavailable (private browsing, blocked data): empty list
    return [];
  }
}

export function lastConversationId(): string | null {
  return loadRecent()[0]?.id ?? null;
}

export function rememberConversation(entry: RecentConversation): void {
  try {
    const all = loadRecent();
    const existing = all.find((c) => c.id === entry.id);
    const merged = { ...existing, ...entry, preview: entry.preview || existing?.preview || '' };
    const others = all.filter((c) => c.id !== entry.id);
    localStorage.setItem(
      RECENT_CONVERSATIONS_KEY,
      JSON.stringify([merged, ...others].slice(0, RECENT_CONVERSATIONS_MAX)),
    );
  } catch {
    // Without storage the page still works
  }
}

/** History entry built from the state of a conversation. */
export function recentFrom(c: ConversationDto): RecentConversation {
  const firstUser = c.messages.find((m) => m.role === 'user');
  const current = c.steps.find((s) => s.state === 'current');
  return {
    id: c.id,
    title: c.title,
    // The premise of the first step is created with the conversation
    createdAt: c.premises[0]?.createdAt ?? new Date().toISOString(),
    updatedAt: c.messages.at(-1)?.createdAt ?? c.premises[0]?.createdAt,
    preview: firstUser ? previewOf(firstUser.content) : '',
    stepIndex: current?.index ?? c.steps.length,
    stepTotal: c.steps.length,
    finished: c.currentStep === null,
  };
}

function previewOf(text: string): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > PREVIEW_MAX_LENGTH ? `${oneLine.slice(0, PREVIEW_MAX_LENGTH)}…` : oneLine;
}
