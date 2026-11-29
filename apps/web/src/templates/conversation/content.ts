/**
 * Text content of the `conversation` template.
 * Convention: one file per template, pure `as const` data,
 * interpolation through `@/utils/content` (`{x}` placeholders).
 */
export const CONVERSATION_CONTENT = {
  header: {
    eyebrow: 'Sujet',
    reportLink: 'Voir le bilan de cohérence →',
  },

  steps: {
    progress: 'Étape {index} sur {total}',
    finished: 'Chaîne terminée',
    tooltip: '{id} : {premise}',
  },

  chat: {
    you: 'Toi',
    examiner: 'Examinateur',
    // Shown before the first message: written like a message of the examiner (see MessageText)
    opening:
      "Première prémisse :\n\n« {premise} »\n\nTu l'acceptes, tu la rejettes (et pourquoi), ou tu suspends ton jugement ?",
    statedLink: 'Lien énoncé par toi : {connectors}',
    connector: '« {connector} »',
    thinking: "L'examinateur réfléchit…",
    contradiction: {
      title: 'Contradiction relevée',
      withPremise: ' avec « {text} »',
    },
  },

  composer: {
    label: 'Ta réponse',
    placeholder: 'Réponds avec tes mots, et donne ta raison si tu rejettes',
    submit: 'Envoyer',
    // Quick replies fill the field: the person can complete the text before sending
    quickReplies: [
      { label: "Oui, je l'accepte", text: "Oui, je l'accepte." },
      { label: 'Non, je la rejette', text: 'Non, je la rejette, parce que ' },
      { label: 'Je ne sais pas', text: 'Je ne sais pas.' },
    ],
  },

  errors: {
    conflict: 'La conversation a changé entre-temps. Recharge la page.',
    modelFailed: "Le modèle n'a pas répondu correctement, ton message n'a pas été enregistré. Réessaie. ({detail})",
  },

  registry: {
    title: 'Registre',
    hint: 'Fond jaune : modifié à ce tour',
    upcoming: 'À venir',
    retracted: 'retirée',
    issue: 'incohérence',
    unknownLabel: '?',
    reason: 'Raison : {reason}',
    rejectionReasonOf: 'Raison du rejet de {label}',
    dependsOn: 'Dépend de {labels}',
    toConfirm: '{label} (à confirmer)',
    dependents: {
      one: '{labels} en dépend',
      many: '{labels} en dépendent',
    },
    contested: 'Déduction contestée{unjustified}{reason}',
    contestedUnjustified: ' sans motif',
    contestedReason: ' : {reason}',
    blocked: 'Ne peut pas être déduite tant que {reasons}.',
    blockReason: {
      rejected_justified: '{step} est rejetée',
      rejected_unjustified: '{step} est rejetée',
      suspended: '{step} est suspendue',
    },
    roles: {
      deduction: 'Déduction',
      startingPoint: 'Point de départ',
      byExaminer: "Avancée par l'examinateur",
      implicitToConfirm: 'Implicite, à confirmer',
      implicit: 'Implicite',
      factual: 'Affirmation de fait',
      stated: 'Dite par toi',
    },
  },
} as const;
