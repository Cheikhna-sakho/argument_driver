// Conversations récentes, gardées dans le navigateur (pas d'endpoint de liste en V1)

export interface RecentConversation {
  id: string;
  createdAt: string;
  // Début du premier message de l'utilisateur ; vide tant qu'il n'a rien envoyé
  preview: string;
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

export function rememberConversation(entry: RecentConversation): void {
  try {
    const others = loadRecent().filter((c) => c.id !== entry.id);
    const existing = loadRecent().find((c) => c.id === entry.id);
    const merged = { ...entry, preview: entry.preview || existing?.preview || '' };
    localStorage.setItem(KEY, JSON.stringify([merged, ...others].slice(0, MAX)));
  } catch {
    // Sans stockage, la page fonctionne quand même
  }
}

export function previewOf(text: string): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > 80 ? `${oneLine.slice(0, 80)}…` : oneLine;
}
