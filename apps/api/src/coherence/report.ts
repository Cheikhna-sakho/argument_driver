import {
  CoherenceIssueDto,
  CoherenceReportDto,
  joinLabels,
  premiseLabels,
  PremiseDto,
  RaisedItemDto,
} from '@app/shared';

// Bilan déterministe. Aucun texte du modèle : toutes les phrases sont fixes et remplies par le
// code à partir du registre et du graphe. Il dit si les positions tiennent ensemble, pas si elles
// sont vraies.

const ISSUE_TITLES: Record<CoherenceIssueDto['type'], string> = {
  dependency_cycle: 'Raisonnement circulaire',
  broken_dependency: 'Conclusion acceptée malgré une base rejetée',
  rejected_conclusion: 'Conclusion rejetée alors que ses bases sont acceptées',
  unpropagated_suspension: 'Base suspendue, conclusion tranchée',
};

const ISSUE_OUTCOMES: Record<CoherenceIssueDto['status'], { badge: string; tone: RaisedItemDto['tone'] }> = {
  resolved: { badge: 'Résolue', tone: 'ok' },
  acknowledged: { badge: 'Maintenue sciemment', tone: 'warn' },
  open: { badge: 'Ouverte', tone: 'warn' },
};

const isRejected = (p: PremiseDto) => p.status === 'rejected_justified' || p.status === 'rejected_unjustified';
const confirmedBases = (p: PremiseDto) => p.dependsOn.filter((d) => d.status === 'confirmed').map((d) => d.baseId);

export interface ReportContext {
  // Prémisses désignées par une contradiction au cours de la conversation (dans l'ordre)
  contradictedIds: string[];
  finished: boolean;
}

export function buildConsequences(premises: PremiseDto[]): CoherenceReportDto['consequences'] {
  const labels = premiseLabels(premises);
  const byId = new Map(premises.map((p) => [p.id, p]));
  const l = (id: string) => labels.get(id) ?? '?';
  const sentences: string[] = [];
  let blocked = false;

  for (const p of premises) {
    const bases = confirmedBases(p)
      .map((id) => byId.get(id))
      .filter((b): b is PremiseDto => !!b);
    if (bases.length === 0) continue;
    const rejected = bases.filter(isRejected);
    const suspended = bases.filter((b) => b.status === 'suspended');
    const all = joinLabels(bases.map((b) => l(b.id)));

    if (rejected.length > 0) {
      blocked = true;
      const unjustified = rejected.filter((b) => b.status === 'rejected_unjustified');
      const how =
        unjustified.length === 0
          ? ' avec une raison'
          : unjustified.length === rejected.length
            ? ' sans donner de raison'
            : '';
      sentences.push(
        `La conclusion ${l(p.id)} dépendait de ${all}. Tu as rejeté ${joinLabels(rejected.map((b) => l(b.id)))}${how}, ` +
          `donc cette chaîne ne permet pas de conclure ${l(p.id)}.`,
      );
    } else if (suspended.length > 0) {
      blocked = true;
      sentences.push(
        `La conclusion ${l(p.id)} dépendait de ${all}. Tu as suspendu ton jugement sur ` +
          `${joinLabels(suspended.map((b) => l(b.id)))}, donc ${l(p.id)} reste en suspens : cette chaîne ne permet ni ` +
          `de l'établir ni de l'écarter.`,
      );
    } else if (bases.every((b) => b.status === 'accepted')) {
      if (p.status === 'accepted') {
        sentences.push(`${l(p.id)} est établie : elle découle de ${all}, que tu as acceptées.`);
      } else if (isRejected(p) && p.inference !== 'unchallenged') {
        sentences.push(
          `Tu acceptes ${all}, mais tu contestes le lien qui mène à ${l(p.id)}` +
            (p.inference === 'contested_justified'
              ? ', avec une raison.'
              : ", sans donner de raison : la déduction n'est pas réfutée pour autant."),
        );
      } else if (isRejected(p)) {
        sentences.push(`Tu acceptes ${all}, mais tu rejettes ${l(p.id)}, qui en est présentée comme la conséquence.`);
      } else if (p.status === 'suspended') {
        sentences.push(`Tu acceptes ${all}, mais tu suspends ton jugement sur ${l(p.id)}, qui en découle.`);
      }
    }
  }

  // Ce sur quoi s'appuient les rejets motivés
  for (const p of premises.filter((x) => x.status === 'rejected_justified')) {
    const reasons = premises.filter((x) => x.parentId === p.id);
    if (reasons.length === 0) continue;
    const reasonBases = [...new Set(reasons.flatMap(confirmedBases))].filter((id) => byId.has(id));
    sentences.push(
      `Ton rejet de ${l(p.id)} s'appuie sur ${joinLabels(reasons.map((r) => l(r.id)))}` +
        (reasonBases.length > 0
          ? `, qui dépend${reasons.length > 1 ? 'ent' : ''} de ${joinLabels(reasonBases.map(l))}.`
          : '.'),
    );
  }

  return {
    sentences,
    note: blocked
      ? "Rejeter ou suspendre une base n'établit pas le contraire de la conclusion : cela montre seulement que cette chaîne ne permet pas de la conclure."
      : null,
  };
}

// Prémisses acceptées sans base confirmée : points de départ admis sans démonstration
export function axiomIds(premises: PremiseDto[]): string[] {
  return premises.filter((p) => p.status === 'accepted' && confirmedBases(p).length === 0).map((p) => p.id);
}

export function buildRaised(
  premises: PremiseDto[],
  issues: CoherenceIssueDto[],
  contradictedIds: string[],
): RaisedItemDto[] {
  const labels = premiseLabels(premises);
  const byId = new Map(premises.map((p) => [p.id, p]));
  const l = (id: string) => labels.get(id) ?? '?';
  const items: RaisedItemDto[] = [];

  for (const p of premises.filter((x) => x.kind === 'implicit')) {
    const outcome = {
      accepted: { text: "Tu l'as acceptée.", badge: 'Confirmée', tone: 'ok' as const },
      rejected_justified: { text: "Tu l'as rejetée, avec une raison.", badge: 'Rejetée', tone: 'ok' as const },
      rejected_unjustified: { text: "Tu l'as rejetée, sans donner de raison.", badge: 'Rejetée', tone: 'ok' as const },
      suspended: { text: 'Tu as suspendu ton jugement.', badge: 'Suspendue', tone: 'info' as const },
      pending: { text: 'Elle attend ta réponse.', badge: 'En attente', tone: 'warn' as const },
    }[p.status];
    items.push({
      kind: 'hidden_premise',
      title: 'Prémisse cachée',
      text: `Ton argument supposait une prémisse que tu n'avais pas dite (${l(p.id)}). ${outcome.text}`,
      badge: outcome.badge,
      tone: outcome.tone,
    });
  }

  for (const id of [...new Set(contradictedIds)]) {
    const p = byId.get(id);
    if (!p) continue;
    const kept = p.status === 'accepted';
    items.push({
      kind: 'contradiction',
      title: 'Contradiction',
      text:
        `Une de tes affirmations contredisait ${l(id)}, que tu avais acceptée. ` +
        (kept ? `Tu as gardé ${l(id)}.` : `Tu as révisé ta position sur ${l(id)}.`),
      badge: 'Tranchée',
      tone: 'ok',
    });
  }

  for (const issue of issues) {
    items.push({
      kind: 'coherence_issue',
      title: ISSUE_TITLES[issue.type],
      text: issue.premiseIds.length > 0 ? `Concerne ${joinLabels(issue.premiseIds.map(l))}.` : 'Détectée par le système.',
      ...ISSUE_OUTCOMES[issue.status],
    });
  }

  for (const p of premises.filter((x) => x.inference !== 'unchallenged')) {
    items.push({
      kind: 'contested_inference',
      title: 'Déduction contestée',
      text:
        `Tu as contesté le lien qui mène à ${l(p.id)}` +
        (p.inference === 'contested_justified'
          ? ', avec une raison.'
          : ", sans donner de raison : il n'est pas réfuté pour autant."),
      badge: 'Contestée',
      tone: 'info',
    });
  }

  const axioms = axiomIds(premises);
  if (axioms.length > 0) {
    items.push({
      kind: 'axioms',
      title: 'Points de départ non démontrés',
      text:
        `${joinLabels(axioms.map(l))} ${axioms.length > 1 ? 'sont admis' : 'est admis'} sans preuve. ` +
        "Quelqu'un qui refuse l'un d'eux n'est pas tenu par la suite.",
      badge: 'À savoir',
      tone: 'info',
    });
  }
  return items;
}

export function buildCoherenceReport(
  premises: PremiseDto[],
  issues: CoherenceIssueDto[],
  context: ReportContext = { contradictedIds: [], finished: true },
): CoherenceReportDto {
  const ids = (predicate: (p: PremiseDto) => boolean) => premises.filter(predicate).map((p) => p.id);
  const byStatus = (status: CoherenceIssueDto['status']) => issues.filter((i) => i.status === status);
  return {
    provisional: !context.finished,
    coherent: byStatus('open').length === 0 && byStatus('acknowledged').length === 0,
    consequences: buildConsequences(premises),
    axioms: axiomIds(premises),
    raised: buildRaised(premises, issues, context.contradictedIds),
    accepted: ids((p) => p.status === 'accepted'),
    rejectedJustified: ids((p) => p.status === 'rejected_justified'),
    rejectedUnjustified: ids((p) => p.status === 'rejected_unjustified'),
    suspended: ids((p) => p.status === 'suspended'),
    retracted: ids((p) => p.retracted),
    contestedInferences: premises
      .filter((p) => p.inference !== 'unchallenged')
      .map((p) => ({ premiseId: p.id, justified: p.inference === 'contested_justified', reason: p.inferenceReason })),
    acknowledgedIssues: byStatus('acknowledged'),
    resolvedIssues: byStatus('resolved'),
    openIssues: byStatus('open'),
  };
}
