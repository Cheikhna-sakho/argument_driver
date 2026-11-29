import type { CoherenceIssueDto, PremiseDto } from '@app/shared';
import { axiomIds, buildCoherenceReport, buildConsequences, buildRaised } from './report';

const premise = (id: string, overrides: Partial<PremiseDto> = {}): PremiseDto => ({
  id,
  text: id,
  author: 'user',
  kind: 'stated',
  status: 'pending',
  reason: null,
  parentId: null,
  stepId: null,
  retracted: false,
  dependsOn: [],
  inference: 'unchallenged',
  inferenceReason: null,
  createdAt: '',
  ...overrides,
});

const issue = (key: string, status: CoherenceIssueDto['status']): CoherenceIssueDto => ({
  key,
  type: 'broken_dependency',
  premiseIds: [],
  status,
  raisedCount: 1,
});

describe('buildCoherenceReport', () => {
  it('groups premises by status, withdrawals and contested inferences', () => {
    const report = buildCoherenceReport(
      [
        premise('a', { status: 'accepted' }),
        premise('b', { status: 'rejected_justified' }),
        premise('c', { status: 'rejected_unjustified', inference: 'contested_unjustified' }),
        premise('d', { status: 'suspended', retracted: true }),
        premise('e', { status: 'rejected_justified', inference: 'contested_justified', inferenceReason: 'le lien ne suit pas' }),
      ],
      [],
    );
    expect(report.accepted).toEqual(['a']);
    expect(report.rejectedJustified).toEqual(['b', 'e']);
    expect(report.rejectedUnjustified).toEqual(['c']);
    expect(report.suspended).toEqual(['d']);
    expect(report.retracted).toEqual(['d']);
    expect(report.contestedInferences).toEqual([
      { premiseId: 'c', justified: false, reason: null },
      { premiseId: 'e', justified: true, reason: 'le lien ne suit pas' },
    ]);
  });

  it('separates maintained, resolved and open inconsistencies', () => {
    const report = buildCoherenceReport([], [issue('k1', 'acknowledged'), issue('k2', 'resolved'), issue('k3', 'open')]);
    expect(report.acknowledgedIssues.map((i) => i.key)).toEqual(['k1']);
    expect(report.resolvedIssues.map((i) => i.key)).toEqual(['k2']);
    expect(report.openIssues.map((i) => i.key)).toEqual(['k3']);
  });
});

describe('« Ce qui en découle » (fixed sentences filled in by the code)', () => {
  const step = (id: string, status: PremiseDto['status'], deps: string[] = [], o: Partial<PremiseDto> = {}) =>
    premise(id, { stepId: id, author: 'ai', kind: null, status, dependsOn: deps.map((baseId) => ({ baseId, status: 'confirmed' })), ...o });

  it('conclusion blocked by a rejection', () => {
    const premises = [step('s3', 'accepted'), step('s4', 'rejected_justified'), step('s5', 'pending', ['s3', 's4'])];
    const { sentences, note } = buildConsequences(premises);
    expect(sentences).toContain(
      'La conclusion s5 dépendait de s3 et s4. Tu as rejeté s4 avec une raison, donc cette chaîne ne permet pas de conclure s5.',
    );
    expect(note).toMatch(/n'établit pas le contraire/);
  });

  it('specifies a rejection without a reason', () => {
    const { sentences } = buildConsequences([step('s4', 'rejected_unjustified'), step('s5', 'pending', ['s4'])]);
    expect(sentences[0]).toContain('Tu as rejeté s4 sans donner de raison');
  });

  it('established conclusion', () => {
    const premises = [step('s1', 'accepted'), step('s2', 'accepted'), step('s3', 'accepted', ['s1', 's2'])];
    const { sentences, note } = buildConsequences(premises);
    expect(sentences).toEqual(['s3 est établie : elle découle de s1 et s2, que tu as acceptées.']);
    expect(note).toBeNull();
  });

  it('conclusion on hold when a base is suspended', () => {
    const { sentences } = buildConsequences([step('s3', 'suspended'), step('s4', 'pending', ['s3'])]);
    expect(sentences[0]).toBe(
      "La conclusion s4 dépendait de s3. Tu as suspendu ton jugement sur s3, donc s4 reste en suspens : cette chaîne ne permet ni de l'établir ni de l'écarter.",
    );
  });

  it('what a justified rejection relies on', () => {
    const premises = [
      step('s4', 'rejected_justified'),
      premise('reason', { parentId: 's4', status: 'accepted', dependsOn: [{ baseId: 'def', status: 'confirmed' }] }),
      premise('def', { kind: 'implicit', status: 'accepted' }),
    ];
    expect(buildConsequences(premises).sentences).toContain("Ton rejet de s4 s'appuie sur p1, qui dépend de p2.");
  });

  it('accepted premise without a base: undemonstrated starting point', () => {
    const premises = [step('s1', 'accepted'), step('s2', 'accepted'), step('s3', 'accepted', ['s1', 's2']), premise('x', { status: 'accepted' })];
    expect(axiomIds(premises)).toEqual(['s1', 's2', 'x']);
    const axioms = buildRaised(premises, [], []).find((i) => i.kind === 'axioms');
    expect(axioms?.text).toBe("s1, s2 et p1 sont admis sans preuve. Quelqu'un qui refuse l'un d'eux n'est pas tenu par la suite.");
  });
});

describe('« Ce qui a été soulevé en chemin »', () => {
  it('hidden premise, settled contradiction and coherence issue, with no model text', () => {
    const premises = [
      premise('s1', { stepId: 's1', author: 'ai', kind: null, status: 'accepted' }),
      premise('h', { kind: 'implicit', status: 'accepted' }),
    ];
    const items = buildRaised(premises, [issue('k', 'resolved')], ['s1']);
    expect(items.map((i) => [i.title, i.text, i.badge])).toEqual([
      ['Prémisse cachée', "Ton argument supposait une prémisse que tu n'avais pas dite (p1). Tu l'as acceptée.", 'Confirmée'],
      ['Contradiction', 'Une de tes affirmations contredisait s1, que tu avais acceptée. Tu as gardé s1.', 'Tranchée'],
      ['Conclusion acceptée malgré une base rejetée', 'Détectée par le système.', 'Résolue'],
      ['Points de départ non démontrés', "s1 et p1 sont admis sans preuve. Quelqu'un qui refuse l'un d'eux n'est pas tenu par la suite.", 'À savoir'],
    ]);
  });

  it('coherent only with no open or maintained inconsistency', () => {
    expect(buildCoherenceReport([], [issue('k', 'resolved')]).coherent).toBe(true);
    expect(buildCoherenceReport([], [issue('k', 'acknowledged')]).coherent).toBe(false);
  });
});
