/**
 * Text content of the `report` template (the coherence report, "bilan").
 * Convention: one file per template, pure `as const` data,
 * interpolation through `@/utils/content` (`{x}` placeholders).
 * A `{ one, many }` entry is picked with `pluralize`.
 */
export const REPORT_CONTENT = {
  breadcrumb: 'Bilan de cohérence · {title}',
  breadcrumbProvisional: ' · provisoire',

  coherent: {
    title: 'Tes positions tiennent ensemble',
    lead: "Aucune incohérence ne reste ouverte entre tes réponses. Cohérent ne veut pas dire vrai : un ensemble cohérent peut reposer sur un point de départ faux. Ce bilan dit seulement si ce que tu soutiens peut être soutenu en même temps.",
  },
  incoherent: {
    title: {
      one: 'Ton raisonnement contient {count} incohérence',
      many: 'Ton raisonnement contient {count} incohérences',
    },
    lead: "Certaines de tes positions ne peuvent pas être soutenues en même temps. Ce bilan dit seulement ce qui tient ensemble, pas ce qui est vrai.",
  },

  provisional: "Bilan provisoire : la chaîne n'est pas terminée{step}.",
  provisionalStep: ' (étape {index} sur {total})',

  counters: {
    accepted: { one: 'prémisse acceptée', many: 'prémisses acceptées' },
    rejected: { one: 'rejetée', many: 'rejetées' },
    rejectedUnjustified: ', dont {count} sans raison',
    suspended: { one: 'suspendue', many: 'suspendues' },
    openIssues: { one: 'incohérence ouverte', many: 'incohérences ouvertes' },
  },

  held: {
    title: 'Ce que tu soutiens',
    unknownLabel: '?',
    // Role of each premise, computed from the registry
    detail: {
      deducedFrom: 'Déduite de {labels}',
      startingPoint: 'Point de départ',
      reasonAgainst: 'Ta raison contre {label}',
      implicitConfirmed: 'Implicite, confirmée par toi',
      implicit: 'Implicite',
      factual: 'Affirmation de fait',
      byExaminer: "Avancée par l'examinateur",
      statedDeducedFrom: 'Dite par toi, déduite de {labels}',
      stated: 'Dite par toi',
    },
  },

  consequences: {
    title: 'Ce qui en découle',
    empty: "Aucune déduction n'a encore été examinée.",
  },

  raised: {
    title: 'Ce qui a été soulevé en chemin',
    empty: "Rien n'a été soulevé pour l'instant.",
  },

  actions: {
    resume: 'Reprendre la conversation',
    otherSubject: 'Essayer un autre sujet',
  },
} as const;
