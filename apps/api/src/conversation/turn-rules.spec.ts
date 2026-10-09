import type { ModuleMap } from '@app/shared';
import type { TurnOutput } from './turn-output.schema';
import {
  computeOutcome,
  decideStep,
  depthOf,
  detectStepMismatch,
  planPremiseChanges,
  RegistryPremise,
} from './turn-rules';

const premise = (overrides: Partial<RegistryPremise> & { id: string }): RegistryPremise => ({
  text: `texte ${overrides.id}`,
  author: 'user',
  status: 'pending',
  reason: null,
  parentId: null,
  stepId: null,
  ...overrides,
});

const output = (overrides: Partial<TurnOutput> = {}): TurnOutput => ({
  message: 'msg',
  premises: [],
  targetPremise: { id: null, text: '' },
  contradiction: null,
  retraction: null,
  dependencyDecisions: [],
  acknowledgedIssues: [],
  stepCompleted: false,
  ...overrides,
});

const proposal = (overrides: Partial<TurnOutput['premises'][number]>) => ({
  id: null,
  text: 't',
  author: 'user' as const,
  kind: 'stated' as const,
  status: 'pending' as const,
  reason: null,
  parentId: null,
  dependsOn: [],
  inference: 'unchallenged' as const,
  inferenceReason: null,
  ...overrides,
});

const map: ModuleMap = {
  id: 'm',
  title: 'M',
  version: 1,
  steps: [
    { id: 's1', premise: 'P1', objections: [], example: false, dependsOn: [] },
    { id: 's2', premise: 'P2', objections: [], example: false, dependsOn: [] },
  ],
};

describe('planPremiseChanges', () => {
  it('crée une nouvelle prémisse quand id est null', () => {
    const plan = planPremiseChanges([], output({ premises: [proposal({ text: 'nouvelle' })] }));
    expect(plan.creates).toHaveLength(1);
    expect(plan.creates[0].text).toBe('nouvelle');
  });

  it('ignore un id inconnu', () => {
    const plan = planPremiseChanges([], output({ premises: [proposal({ id: 'x' })] }));
    expect(plan.updates).toHaveLength(0);
    expect(plan.rejected[0].rule).toBe('unknown_id');
  });

  it('retire un parentId inconnu', () => {
    const plan = planPremiseChanges([], output({ premises: [proposal({ parentId: 'x' })] }));
    expect(plan.creates[0].parentId).toBeNull();
    expect(plan.rejected[0].rule).toBe('unknown_parent');
  });

  it('interdit le retour à pending', () => {
    const registry = [premise({ id: 'p1', status: 'suspended' })];
    const plan = planPremiseChanges(registry, output({ premises: [proposal({ id: 'p1' })] }));
    expect(plan.updates).toHaveLength(0);
    expect(plan.rejected[0].rule).toBe('no_return_to_pending');
  });

  it("verrouille une prémisse acceptée sans contradiction ni retrait", () => {
    const registry = [premise({ id: 'p1', status: 'accepted' })];
    const plan = planPremiseChanges(
      registry,
      output({ premises: [proposal({ id: 'p1', status: 'rejected_justified', reason: 'r' })] }),
    );
    expect(plan.updates).toHaveLength(0);
    expect(plan.rejected[0].rule).toBe('accepted_locked');
  });

  it('déverrouille une prémisse acceptée désignée par une contradiction', () => {
    const registry = [premise({ id: 'p1', status: 'accepted' })];
    const plan = planPremiseChanges(
      registry,
      output({
        premises: [proposal({ id: 'p1', status: 'suspended' })],
        contradiction: { premiseId: 'p1', explanation: 'e' },
      }),
    );
    expect(plan.updates).toEqual([{ id: 'p1', status: 'suspended', reason: null, retracted: false }]);
  });

  it('applique un retrait avec le statut proposé et le marque comme retrait', () => {
    const registry = [premise({ id: 'p1', status: 'accepted' })];
    const plan = planPremiseChanges(
      registry,
      output({
        premises: [proposal({ id: 'p1', status: 'rejected_justified', reason: 'r' })],
        retraction: { premiseId: 'p1', reason: 'r' },
      }),
    );
    expect(plan.updates).toEqual([
      { id: 'p1', status: 'rejected_justified', reason: 'r', retracted: true },
    ]);
  });

  it('suspend une prémisse retirée sans statut proposé', () => {
    const registry = [premise({ id: 'p1', status: 'accepted' })];
    const plan = planPremiseChanges(
      registry,
      output({ retraction: { premiseId: 'p1', reason: "j'ai changé d'avis" } }),
    );
    expect(plan.updates).toEqual([
      { id: 'p1', status: 'suspended', reason: "j'ai changé d'avis", retracted: true },
    ]);
  });

  it("ignore un retrait qui vise une prémisse non acceptée", () => {
    const registry = [premise({ id: 'p1', status: 'suspended' })];
    const plan = planPremiseChanges(registry, output({ retraction: { premiseId: 'p1', reason: 'r' } }));
    expect(plan.updates).toHaveLength(0);
    expect(plan.rejected[0].rule).toBe('retraction_target_not_accepted');
  });

  it("refuse que le modèle crée lui-même la prémisse d'une étape", () => {
    const plan = planPremiseChanges(
      [],
      output({ premises: [proposal({ text: ' p2 ' }), proposal({ text: 'autre' })] }),
      ['P2'],
    );
    expect(plan.creates.map((c) => c.text)).toEqual(['autre']);
    expect(plan.rejected[0].rule).toBe('step_premise_reserved');
  });

  it('autorise le passage de rejected_unjustified à rejected_justified', () => {
    const registry = [premise({ id: 'p1', status: 'rejected_unjustified' })];
    const plan = planPremiseChanges(
      registry,
      output({ premises: [proposal({ id: 'p1', status: 'rejected_justified', reason: 'r' })] }),
    );
    expect(plan.updates[0].status).toBe('rejected_justified');
  });
});

describe('depthOf', () => {
  it('compte la longueur de la chaîne parentId', () => {
    const registry = [
      premise({ id: 'a' }),
      premise({ id: 'b', parentId: 'a' }),
      premise({ id: 'c', parentId: 'b' }),
    ];
    expect(depthOf('a', registry)).toBe(0);
    expect(depthOf('c', registry)).toBe(2);
  });

  it('se termine même en cas de cycle', () => {
    const registry = [premise({ id: 'a', parentId: 'b' }), premise({ id: 'b', parentId: 'a' })];
    expect(depthOf('a', registry)).toBeLessThanOrEqual(2);
  });
});

describe('decideStep', () => {
  const base = { map, currentStepId: 's1', targetPremiseId: null, contradiction: false, hiddenPremiseRaised: false };

  it("avance quand la prémisse de l'étape est acceptée", () => {
    const after = [premise({ id: 'p1', stepId: 's1', status: 'accepted' })];
    const decision = decideStep({ ...base, registryBefore: [], registryAfter: after });
    expect(decision).toEqual({ advanced: true, nextStepId: 's2', blocked: false });
  });

  it("n'avance pas tant que la prémisse de l'étape est pending", () => {
    const after = [premise({ id: 'p1', stepId: 's1' })];
    expect(decideStep({ ...base, registryBefore: [], registryAfter: after }).advanced).toBe(false);
  });

  it("n'avance pas pendant un tour de contradiction", () => {
    const after = [premise({ id: 'p1', stepId: 's1', status: 'accepted' })];
    const decision = decideStep({ ...base, contradiction: true, registryBefore: [], registryAfter: after });
    expect(decision.advanced).toBe(false);
  });

  it("n'avance pas pendant un tour qui relève une prémisse cachée", () => {
    const after = [premise({ id: 'p1', stepId: 's1', status: 'accepted' })];
    const decision = decideStep({ ...base, hiddenPremiseRaised: true, registryBefore: [], registryAfter: after });
    expect(decision.advanced).toBe(false);
  });

  it("n'avance pas pendant un tour où un problème de cohérence est le sujet", () => {
    const after = [premise({ id: 'p1', stepId: 's1', status: 'accepted' })];
    const decision = decideStep({ ...base, coherenceIssueRaised: true, registryBefore: [], registryAfter: after });
    expect(decision.advanced).toBe(false);
  });

  describe('déduction contestée sans motif', () => {
    const contested = premise({ id: 'p1', stepId: 's1', status: 'rejected_justified', reason: 'r', inference: 'contested_unjustified' });

    it("n'avance pas au tour où la contestation apparaît (le motif est demandé)", () => {
      const before = [premise({ id: 'p1', stepId: 's1' })];
      expect(decideStep({ ...base, registryBefore: before, registryAfter: [contested] }).advanced).toBe(false);
    });

    it("avance au tour suivant si aucun motif n'est venu", () => {
      expect(decideStep({ ...base, registryBefore: [contested], registryAfter: [contested] }).advanced).toBe(true);
    });
  });

  it('termine la chaîne après la dernière étape', () => {
    const after = [premise({ id: 'p2', stepId: 's2', status: 'suspended' })];
    const decision = decideStep({ ...base, currentStepId: 's2', registryBefore: [], registryAfter: after });
    expect(decision).toEqual({ advanced: true, nextStepId: null, blocked: false });
  });

  describe('rejet non motivé', () => {
    it("n'avance pas au tour où le rejet apparaît (la justification est demandée)", () => {
      const before = [premise({ id: 'p1', stepId: 's1' })];
      const after = [premise({ id: 'p1', stepId: 's1', status: 'rejected_unjustified' })];
      expect(decideStep({ ...base, registryBefore: before, registryAfter: after }).advanced).toBe(false);
    });

    it('avance au tour suivant si aucune raison n\'est venue', () => {
      const before = [premise({ id: 'p1', stepId: 's1', status: 'rejected_unjustified' })];
      const after = [premise({ id: 'p1', stepId: 's1', status: 'rejected_unjustified' })];
      expect(decideStep({ ...base, registryBefore: before, registryAfter: after }).advanced).toBe(true);
    });
  });

  describe('sous-prémisses en attente', () => {
    const after = [
      premise({ id: 'p1', stepId: 's1', status: 'rejected_justified', reason: 'r' }),
      premise({ id: 'r1', parentId: 'p1' }),
      premise({ id: 'other' }),
    ];

    it("n'avance pas tant qu'une raison est en cours d'examen", () => {
      const decision = decideStep({ ...base, targetPremiseId: 'r1', registryBefore: [], registryAfter: after });
      expect(decision).toEqual({ advanced: false, nextStepId: 's1', blocked: false });
    });

    it('signale une étape bloquée quand la conversation part ailleurs', () => {
      const decision = decideStep({ ...base, targetPremiseId: 'other', registryBefore: [], registryAfter: after });
      expect(decision).toEqual({ advanced: false, nextStepId: 's1', blocked: true });
      const plan = { creates: [], updates: [], rejected: [] };
      expect(computeOutcome({ contradiction: false, stepMismatch: false, decision, plan })).toBe('step_blocked');
    });
  });
});

describe('computeOutcome', () => {
  const stay = { advanced: false, nextStepId: 's1', blocked: false };
  const empty = { creates: [], updates: [], rejected: [] };

  it('donne la priorité à la contradiction', () => {
    const decision = { advanced: true, nextStepId: 's2', blocked: false };
    expect(computeOutcome({ contradiction: true, stepMismatch: false, decision, plan: empty })).toBe('contradiction_flagged');
  });

  it("distingue avancée d'étape et fin de chaîne", () => {
    expect(computeOutcome({ contradiction: false, stepMismatch: false, decision: { ...stay, advanced: true, nextStepId: 's2' }, plan: empty })).toBe('step_advanced');
    expect(computeOutcome({ contradiction: false, stepMismatch: false, decision: { ...stay, advanced: true, nextStepId: null }, plan: empty })).toBe('chain_finished');
  });

  it('classe la prémisse cachée juste après la contradiction', () => {
    const plan = {
      creates: [{ text: 't', author: 'user' as const, kind: 'implicit' as const, status: 'pending' as const, reason: null, parentId: null }],
      updates: [],
      rejected: [],
    };
    expect(computeOutcome({ contradiction: false, stepMismatch: false, decision: stay, plan })).toBe('hidden_premise_raised');
    expect(computeOutcome({ contradiction: true, stepMismatch: false, decision: stay, plan })).toBe('contradiction_flagged');
  });

  it("place le problème de cohérence juste après la contradiction", () => {
    const decision = { advanced: true, nextStepId: 's2', blocked: false };
    expect(
      computeOutcome({ contradiction: false, stepMismatch: true, decision, plan: empty, coherenceSubject: 'dependency_cycle' }),
    ).toBe('dependency_cycle');
    expect(
      computeOutcome({ contradiction: true, stepMismatch: false, decision, plan: empty, coherenceSubject: 'dependency_cycle' }),
    ).toBe('contradiction_flagged');
  });

  it('renvoie no_change quand rien ne bouge', () => {
    expect(computeOutcome({ contradiction: false, stepMismatch: false, decision: stay, plan: empty })).toBe('no_change');
  });
});

describe('detectStepMismatch', () => {
  const advanced = { advanced: true, nextStepId: 's2', blocked: false };
  const stay = { advanced: false, nextStepId: 's1', blocked: false };

  it("pas de désaccord quand le modèle enchaîne et que le code avance", () => {
    expect(detectStepMismatch({ nextStepId: 's2', decision: advanced, targetPremiseId: 's2' })).toBe(false);
  });

  it("pas de désaccord quand ni l'un ni l'autre n'avance", () => {
    expect(detectStepMismatch({ nextStepId: 's2', decision: stay, targetPremiseId: 'p1' })).toBe(false);
  });

  it("désaccord quand le code avance mais que le message vise encore l'ancienne prémisse", () => {
    expect(detectStepMismatch({ nextStepId: 's2', decision: advanced, targetPremiseId: 'p1' })).toBe(true);
  });

  it("désaccord quand le modèle enchaîne mais que le code n'avance pas", () => {
    expect(detectStepMismatch({ nextStepId: 's2', decision: stay, targetPremiseId: 's2' })).toBe(true);
  });

  it("jamais de désaccord à la dernière étape (pas d'étape suivante)", () => {
    expect(detectStepMismatch({ nextStepId: null, decision: stay, targetPremiseId: 'p2' })).toBe(false);
  });

  it('step_mismatch passe après la contradiction dans les outcomes', () => {
    const plan = { creates: [], updates: [], rejected: [] };
    expect(computeOutcome({ contradiction: false, stepMismatch: true, decision: advanced, plan })).toBe('step_mismatch');
    expect(computeOutcome({ contradiction: true, stepMismatch: true, decision: advanced, plan })).toBe('contradiction_flagged');
  });
});
