import type { DependencyEdge } from './detect-issues';
import {
  CoherenceRegistryPremise,
  openIssues,
  planDependencyChanges,
  planInferenceChanges,
  reconcileIssues,
  validateAcknowledgements,
} from './coherence-rules';

const p = (id: string, stepId: string | null = null, inference: CoherenceRegistryPremise['inference'] = 'unchallenged') => ({
  id,
  stepId,
  inference,
});
const edge = (premiseId: string, baseId: string, status: DependencyEdge['status']): DependencyEdge => ({
  premiseId,
  baseId,
  status,
});

describe('planDependencyChanges', () => {
  const registry = [
    { ...p('c'), author: 'user' as const },
    { ...p('a'), author: 'user' as const },
    { ...p('x'), author: 'ai' as const },
    { ...p('sp3', 's3'), author: 'ai' as const },
  ];
  const inferred = (ref: string) => ({ ref, origin: 'inferred' as const });
  const stated = (ref: string) => ({ ref, origin: 'stated' as const });
  const base = { registry, edges: [] as DependencyEdge[], decisions: [], statedAllowed: false };

  it('creates proposed edges for reconstructed links, accepting a step id as a base', () => {
    const plan = planDependencyChanges({ ...base, proposals: [{ premiseId: 'c', refs: [inferred('a'), inferred('s3')] }] });
    expect(plan.creates).toEqual([
      { premiseId: 'c', baseId: 'a', status: 'proposed' },
      { premiseId: 'c', baseId: 'sp3', status: 'proposed' },
    ]);
  });

  describe('link declared "stated by the person"', () => {
    it('confirmed outright if the message contains a premise or conclusion connector', () => {
      const plan = planDependencyChanges({ ...base, statedAllowed: true, proposals: [{ premiseId: 'c', refs: [stated('a')] }] });
      expect(plan.creates).toEqual([{ premiseId: 'c', baseId: 'a', status: 'confirmed' }]);
      expect(plan.rejected).toEqual([]);
    });

    it('falls back to proposed without a connector, and the disagreement is noted', () => {
      const plan = planDependencyChanges({ ...base, statedAllowed: false, proposals: [{ premiseId: 'c', refs: [stated('a')] }] });
      expect(plan.creates).toEqual([{ premiseId: 'c', baseId: 'a', status: 'proposed' }]);
      expect(plan.rejected).toEqual([{ rule: 'stated_without_connector', detail: 'c <- a' }]);
    });

    it('falls back to proposed on an AI premise, even with a connector', () => {
      const plan = planDependencyChanges({ ...base, statedAllowed: true, proposals: [{ premiseId: 'x', refs: [stated('a')] }] });
      expect(plan.creates[0].status).toBe('proposed');
      expect(plan.rejected[0].rule).toBe('stated_on_ai_premise');
    });
  });

  it('refuses to add dependencies to a map premise', () => {
    const plan = planDependencyChanges({ ...base, statedAllowed: true, proposals: [{ premiseId: 'sp3', refs: [stated('a')] }] });
    expect(plan.creates).toEqual([]);
    expect(plan.rejected[0].rule).toBe('step_dependencies_fixed');
  });

  it('resolves a base created in the same turn by its exact text, never by approximation', () => {
    const withTexts = [
      { ...p('rain'), author: 'user' as const, text: 'Il va pleuvoir.' },
      { ...p('umbrella'), author: 'user' as const, text: 'Je prends un parapluie.' },
    ];
    const plan = planDependencyChanges({
      ...base,
      registry: withTexts,
      statedAllowed: true,
      proposals: [{ premiseId: 'umbrella', refs: [stated('il va pleuvoir'), stated('Il pleuvra.')] }],
    });
    expect(plan.creates).toEqual([{ premiseId: 'umbrella', baseId: 'rain', status: 'confirmed' }]);
    expect(plan.rejected).toEqual([{ rule: 'unknown_base', detail: 'Il pleuvra.' }]);
  });

  it('ignores an unknown base', () => {
    const plan = planDependencyChanges({ ...base, proposals: [{ premiseId: 'c', refs: [inferred('zz')] }] });
    expect(plan.rejected[0].rule).toBe('unknown_base');
  });

  it('does not recreate a refused edge (add only, no reactivation)', () => {
    const plan = planDependencyChanges({
      ...base,
      statedAllowed: true,
      edges: [edge('c', 'a', 'rejected')],
      proposals: [{ premiseId: 'c', refs: [stated('a')] }],
    });
    expect(plan.creates).toEqual([]);
  });

  it('confirms or refuses a proposed edge, and only that one', () => {
    const plan = planDependencyChanges({
      ...base,
      edges: [edge('c', 'a', 'proposed'), edge('c', 'sp3', 'confirmed')],
      proposals: [],
      decisions: [
        { premiseId: 'c', baseId: 'a', decision: 'confirmed' },
        { premiseId: 'c', baseId: 's3', decision: 'rejected' },
      ],
    });
    expect(plan.decisions).toEqual([{ premiseId: 'c', baseId: 'a', status: 'confirmed' }]);
    expect(plan.rejected[0].rule).toBe('decision_not_applicable');
  });
});

describe('planInferenceChanges', () => {
  const edges = [edge('c', 'a', 'confirmed')];

  it('accepts a contest on a conclusion that has a confirmed base', () => {
    const { updates } = planInferenceChanges({
      registry: [p('c')],
      edges,
      proposals: [{ id: 'c', inference: 'contested_unjustified', inferenceReason: null }],
    });
    expect(updates).toEqual([{ id: 'c', inference: 'contested_unjustified', inferenceReason: null }]);
  });

  it('allows going from "without reason" to "with reason"', () => {
    const { updates } = planInferenceChanges({
      registry: [p('c', null, 'contested_unjustified')],
      edges,
      proposals: [{ id: 'c', inference: 'contested_justified', inferenceReason: 'le lien ne suit pas' }],
    });
    expect(updates[0].inference).toBe('contested_justified');
  });

  it('forbids going back to "not contested" and downgrading', () => {
    const back = planInferenceChanges({
      registry: [p('c', null, 'contested_justified')],
      edges,
      proposals: [{ id: 'c', inference: 'unchallenged', inferenceReason: null }],
    });
    expect(back.rejected[0].rule).toBe('no_return_to_unchallenged');
    const down = planInferenceChanges({
      registry: [p('c', null, 'contested_justified')],
      edges,
      proposals: [{ id: 'c', inference: 'contested_unjustified', inferenceReason: null }],
    });
    expect(down.rejected[0].rule).toBe('inference_downgrade');
  });

  it('refuses a contest without a confirmed base (a proposed edge is not enough)', () => {
    const { rejected } = planInferenceChanges({
      registry: [p('c')],
      edges: [edge('c', 'a', 'proposed')],
      proposals: [{ id: 'c', inference: 'contested_unjustified', inferenceReason: null }],
    });
    expect(rejected[0].rule).toBe('inference_without_bases');
  });
});

describe('validateAcknowledgements', () => {
  it('accepts only an open inconsistency that was already raised', () => {
    const rows = [
      { key: 'k1', type: 't', status: 'open' as const, raisedCount: 1 },
      { key: 'k2', type: 't', status: 'open' as const, raisedCount: 0 },
    ];
    const { accepted, rejected } = validateAcknowledgements(['k1', 'k2', 'k3'], rows);
    expect(accepted).toEqual(['k1']);
    expect(rejected.map((r) => r.detail)).toEqual(['k2', 'k3']);
  });
});

describe('openIssues / reconcileIssues', () => {
  const issue = (key: string) => ({ key, type: 'broken_dependency' as const, premiseIds: ['c', 'b'] });

  it('does not reinject a knowingly maintained inconsistency', () => {
    const rows = [{ key: 'k1', type: 't', status: 'acknowledged' as const, raisedCount: 1 }];
    expect(openIssues([issue('k1'), issue('k2')], rows).map((i) => i.key)).toEqual(['k2']);
  });

  it('creates, reopens, resolves and marks as maintained', () => {
    const rows = [
      { key: 'gone', type: 't', status: 'open' as const, raisedCount: 1 },
      { key: 'back', type: 't', status: 'resolved' as const, raisedCount: 1 },
      { key: 'kept', type: 't', status: 'open' as const, raisedCount: 1 },
    ];
    const plan = reconcileIssues({
      rows,
      detected: [issue('new'), issue('back'), issue('kept')],
      acknowledged: ['kept'],
      subjectKey: 'kept',
    });
    expect(plan.create.map((i) => i.key)).toEqual(['new']);
    expect(plan.reopen).toEqual(['back']);
    expect(plan.resolve).toEqual(['gone']);
    expect(plan.acknowledge).toEqual(['kept']);
    expect(plan.raised).toBe('kept');
  });
});
