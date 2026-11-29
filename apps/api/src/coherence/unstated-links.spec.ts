import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { analyzeMessage, LexiconSchema } from '../lexicon/connectors';
import { LEXICON_DIR } from '../common/constants/paths.const';
import { planDependencyChanges } from './coherence-rules';
import { DependencyEdge, detectIssues } from './detect-issues';

// A circle phrased WITHOUT a connector: even if the model declares the links "stated", the code
// keeps them pending, and no cycle exists until the person has confirmed them.

const lexicon = LexiconSchema.parse(
  JSON.parse(readFileSync(resolve(LEXICON_DIR, 'connectors.v1.json'), 'utf8')),
);

const registry = [
  { id: 'a', stepId: null, inference: 'unchallenged' as const, author: 'user' as const },
  { id: 'b', stepId: null, inference: 'unchallenged' as const, author: 'user' as const },
  { id: 'c', stepId: null, inference: 'unchallenged' as const, author: 'user' as const },
];
const premises = registry.map((p) => ({ id: p.id, status: 'pending' as const, inference: p.inference }));
// The model declares the three links of the circle as "stated by the person"
const statedCycle = [
  { premiseId: 'a', refs: [{ ref: 'b', origin: 'stated' as const }] },
  { premiseId: 'b', refs: [{ ref: 'c', origin: 'stated' as const }] },
  { premiseId: 'c', refs: [{ ref: 'a', origin: 'stated' as const }] },
];

function turn(message: string, edges: DependencyEdge[], confirm = false) {
  const plan = planDependencyChanges({
    registry,
    edges,
    proposals: confirm ? [] : statedCycle,
    decisions: confirm
      ? edges.map((e) => ({ premiseId: e.premiseId, baseId: e.baseId, decision: 'confirmed' as const }))
      : [],
    statedAllowed: analyzeMessage(message, lexicon).argumentative,
  });
  const decided = new Map(plan.decisions.map((d) => [`${d.premiseId}|${d.baseId}`, d.status]));
  const after = [
    ...edges.map((e) => ({ ...e, status: decided.get(`${e.premiseId}|${e.baseId}`) ?? e.status })),
    ...plan.creates,
  ];
  return { plan, edges: after, cycles: detectIssues(premises, after).filter((i) => i.type === 'dependency_cycle') };
}

describe.each([
  {
    side: 'croyant',
    withoutConnector: "Dieu existe. Le texte sacré le dit. Et le texte dit vrai : Dieu l'a inspiré.",
    withConnector: "Dieu existe, parce que le texte sacré le dit, et le texte dit vrai parce que Dieu l'a inspiré.",
  },
  {
    side: 'athée',
    withoutConnector:
      'Seule la science dit vrai. C’est un résultat établi par la science. Et ce résultat est vrai : seule la science dit vrai.',
    withConnector:
      'Seule la science dit vrai, parce que c’est un résultat établi par la science ; et ce résultat est vrai parce que seule la science dit vrai.',
  },
])('unstated link ($side)', ({ withoutConnector, withConnector }) => {
  it('the message contains no premise or conclusion connector', () => {
    expect(analyzeMessage(withoutConnector, lexicon).argumentative).toBe(false);
  });

  it('no "stated" link accepted, no cycle before confirmation', () => {
    const t1 = turn(withoutConnector, []);
    expect(t1.plan.creates.every((e) => e.status === 'proposed')).toBe(true);
    expect(t1.plan.rejected.map((r) => r.rule)).toEqual([
      'stated_without_connector',
      'stated_without_connector',
      'stated_without_connector',
    ]);
    expect(t1.cycles).toEqual([]);
  });

  it('the cycle appears once the links are confirmed by the person', () => {
    const t1 = turn(withoutConnector, []);
    const t2 = turn("Oui, c'est bien mon raisonnement.", t1.edges, true);
    expect(t2.cycles).toHaveLength(1);
  });

  it('control: with « parce que », the link is stated and the cycle is detected right away', () => {
    const t1 = turn(withConnector, []);
    expect(t1.plan.creates.every((e) => e.status === 'confirmed')).toBe(true);
    expect(t1.cycles).toHaveLength(1);
  });
});
