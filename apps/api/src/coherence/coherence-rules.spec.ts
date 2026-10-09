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
  const registry = [p('c'), p('a'), p('sp3', 's3')];

  it('crée des arêtes proposées, en acceptant un id d’étape comme base', () => {
    const plan = planDependencyChanges({ registry, edges: [], proposals: [{ premiseId: 'c', refs: ['a', 's3'] }], decisions: [] });
    expect(plan.creates).toEqual([
      { premiseId: 'c', baseId: 'a' },
      { premiseId: 'c', baseId: 'sp3' },
    ]);
  });

  it('refuse d’ajouter des dépendances à une prémisse de la carte', () => {
    const plan = planDependencyChanges({ registry, edges: [], proposals: [{ premiseId: 'sp3', refs: ['a'] }], decisions: [] });
    expect(plan.creates).toEqual([]);
    expect(plan.rejected[0].rule).toBe('step_dependencies_fixed');
  });

  it('ignore une base inconnue', () => {
    const plan = planDependencyChanges({ registry, edges: [], proposals: [{ premiseId: 'c', refs: ['zz'] }], decisions: [] });
    expect(plan.rejected[0].rule).toBe('unknown_base');
  });

  it('ne recrée pas une arête refusée (ajout seulement, sans réactivation)', () => {
    const plan = planDependencyChanges({
      registry,
      edges: [edge('c', 'a', 'rejected')],
      proposals: [{ premiseId: 'c', refs: ['a'] }],
      decisions: [],
    });
    expect(plan.creates).toEqual([]);
  });

  it('confirme ou refuse une arête proposée, et seulement elle', () => {
    const plan = planDependencyChanges({
      registry,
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

  it('accepte une contestation sur une conclusion qui a une base confirmée', () => {
    const { updates } = planInferenceChanges({
      registry: [p('c')],
      edges,
      proposals: [{ id: 'c', inference: 'contested_unjustified', inferenceReason: null }],
    });
    expect(updates).toEqual([{ id: 'c', inference: 'contested_unjustified', inferenceReason: null }]);
  });

  it('permet de passer de « sans motif » à « avec motif »', () => {
    const { updates } = planInferenceChanges({
      registry: [p('c', null, 'contested_unjustified')],
      edges,
      proposals: [{ id: 'c', inference: 'contested_justified', inferenceReason: 'le lien ne suit pas' }],
    });
    expect(updates[0].inference).toBe('contested_justified');
  });

  it('interdit le retour à « non contestée » et la rétrogradation', () => {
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

  it('refuse une contestation sans base confirmée (une arête proposée ne suffit pas)', () => {
    const { rejected } = planInferenceChanges({
      registry: [p('c')],
      edges: [edge('c', 'a', 'proposed')],
      proposals: [{ id: 'c', inference: 'contested_unjustified', inferenceReason: null }],
    });
    expect(rejected[0].rule).toBe('inference_without_bases');
  });
});

describe('validateAcknowledgements', () => {
  it('accepte seulement une incohérence ouverte déjà soulevée', () => {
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

  it('ne réinjecte pas une incohérence maintenue sciemment', () => {
    const rows = [{ key: 'k1', type: 't', status: 'acknowledged' as const, raisedCount: 1 }];
    expect(openIssues([issue('k1'), issue('k2')], rows).map((i) => i.key)).toEqual(['k2']);
  });

  it('crée, rouvre, résout et marque comme maintenue', () => {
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
