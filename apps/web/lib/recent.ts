// Conversations récentes, gardées dans le navigateur (pas d'endpoint de liste en V1)

import type { ConversationDto } from '@app/shared';

export interface RecentConversation {
  id: string;
  title?: string;
  createdAt: string;
  updatedAt?: string;
  // Début du premier message de l'utilisateur ; vide tant qu'il n'a rien envoyé
  preview: string;
  stepIndex?: number;
  stepTotal?: number;
  finished?: boolean;
}

const KEY = 'recent-conversations';
const MAX = 20;

export function loadRecent(): RecentConversation[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as RecentConversation[]) : [];
  } catch {
    // Stockage indisponible (navigation privée, données bloquées) : liste vide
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
    localStorage.setItem(KEY, JSON.stringify([merged, ...others].slice(0, MAX)));
  } catch {
    // Sans stockage, la page fonctionne quand même
  }
}

// Entrée d'historique à partir de l'état d'une conversation
export function recentFrom(c: ConversationDto): RecentConversation {
  const firstUser = c.messages.find((m) => m.role === 'user');
  const current = c.steps.find((s) => s.state === 'current');
  return {
    id: c.id,
    title: c.title,
    // La prémisse de la 1re étape est créée avec la conversation
    createdAt: c.premises[0]?.createdAt ?? new Date().toISOString(),
    updatedAt: c.messages.at(-1)?.createdAt ?? c.premises[0]?.createdAt,
    preview: firstUser ? previewOf(firstUser.content) : '',
    stepIndex: current?.index ?? c.steps.length,
    stepTotal: c.steps.length,
    finished: c.currentStep === null,
  };
}

export function previewOf(text: string): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > 80 ? `${oneLine.slice(0, 80)}…` : oneLine;
}
