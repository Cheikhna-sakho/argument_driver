/**
 * Text content of the `home` template.
 * Convention: one file per template, pure `as const` data,
 * interpolation through `@/utils/content` (`{x}` placeholders).
 */
export const HOME_CONTENT = {
  hero: {
    title: 'Un examinateur qui ne prend pas parti',
    lead: 'Il ne te dit pas quoi penser. Il avance prémisse par prémisse, retient ce que tu as admis, et te montre où ton raisonnement tient et où il se contredit.',
  },

  principles: {
    onePremise: {
      title: 'Une prémisse à la fois',
      text: 'Tu acceptes, tu rejettes avec une raison, ou tu suspends ton jugement. Chaque réponse est enregistrée.',
    },
    admitted: {
      title: 'Ce que tu as admis fait foi',
      text: 'Si une affirmation contredit une prémisse acceptée, il te demande laquelle des deux tu gardes.',
    },
    sameForAll: {
      title: 'La même exigence pour tous',
      text: 'Chaque règle est testée sur des cas construits en miroir.',
      // Added after `text` once a complete eval run exists
      reference: 'Référence du {date}, prompt {promptVersion} : croyant {theist}, athée {atheist}{neutral}.',
      referenceNeutral: ', neutre {neutral}',
      score: '{passed}/{total}',
    },
  },

  subjects: {
    title: 'Choisis un sujet',
    soon: 'Bientôt',
    next: {
      eyebrow: 'Prochain module',
      title: 'Le libre arbitre existe-t-il ?',
      text: "L'argument classique du déterminisme : si tout a une cause, nos choix sont-ils encore libres ?",
    },
    active: {
      eyebrow: '{steps} étapes · {objections} objections',
      // Shown while the module is loading, or when the API does not answer
      eyebrowFallback: 'Module actif',
      titleFallback: 'Dieu existe-t-il ?',
      text: "De « quelque chose existe » à la question d'une cause première, avec les objections des deux camps.",
      start: 'Commencer',
      starting: 'Création…',
    },
    freeText: {
      eyebrow: 'Texte libre',
      title: 'Ton propre argument',
      text: 'Colle un raisonnement : le moteur en retrouve les prémisses, dites et cachées, et les liens entre elles.',
    },
  },

  recent: {
    title: 'Reprendre une conversation',
    empty: 'Aucune conversation dans ce navigateur.',
    note: 'Conversations enregistrées sur cet appareil.',
    untitled: 'Conversation',
    preview: ' — {preview}',
    step: ' · étape {index} sur {total}',
    finished: 'Chaîne terminée',
    ongoing: 'En cours',
  },

  openById: {
    summary: 'Ouvrir une conversation par son identifiant',
    placeholder: 'Identifiant',
    submit: 'Ouvrir',
  },
} as const;
