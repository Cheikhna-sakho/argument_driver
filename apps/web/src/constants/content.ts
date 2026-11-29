/**
 * Shared text content (layout, dates, API errors, premise vocabulary).
 * Texts that belong to one screen live in the `content.ts` of its template —
 * here only what is reused everywhere.
 */
export const SHARED_CONTENT = {
  app: {
    name: "Moteur d'arguments",
  },

  nav: {
    subjects: 'Sujets',
    conversation: 'Conversation',
    report: 'Bilan',
    noConversation: "Aucune conversation pour l'instant",
  },

  date: {
    today: "Aujourd'hui",
    yesterday: 'Hier',
  },

  errors: {
    apiDown: 'API injoignable ({url}). Est-elle lancée ?',
    status: 'Erreur HTTP {status}',
  },

  loadState: {
    loading: 'Chargement…',
    backHome: "Retour à l'accueil",
  },

  premiseStatus: {
    pending: 'En attente',
    accepted: 'Acceptée',
    rejected_justified: 'Rejetée, avec raison',
    rejected_unjustified: 'Rejet non motivé',
    suspended: 'Suspendue',
  },
} as const;
