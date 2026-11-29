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
  it('creates a new premise when id is null', () => {
    const plan = planPremiseChanges([], output({ premises: [proposal({ text: 'nouvelle' })] }));
    expect(plan.creates).toHaveLength(1);
    expect(plan.creates[0].text).toBe('nouvelle');
  });

  it('ignores an unknown id', () => {
    const plan = planPremiseChanges([], output({ premises: [proposal({ id: 'x' })] }));
    expect(plan.updates).toHaveLength(0);
    expect(plan.rejected[0].rule).toBe('unknown_id');
  });

  it('drops an unknown parentId', () => {
    const plan = planPremiseChanges([], output({ premises: [proposal({ parentId: 'x' })] }));
    expect(plan.creates[0].parentId).toBeNull();
    expect(plan.rejected[0].rule).toBe('unknown_parent');
  });

  it('forbids going back to pending', () => {
    const registry = [premise({ id: 'p1', status: 'suspended' })];
    const plan = planPremiseChanges(registry, output({ premises: [proposal({ id: 'p1' })] }));
    expect(plan.updates).toHaveLength(0);
    expect(plan.rejected[0].rule).toBe('no_return_to_pending');
  });

  it('locks an accepted premise without a contradiction or a withdrawal', () => {
    const registry = [premise({ id: 'p1', status: 'accepted' })];
    const plan = planPremiseChanges(
      registry,
      output({ premises: [proposal({ id: 'p1', status: 'rejected_justified', reason: 'r' })] }),
    );
    expect(plan.updates).toHaveLength(0);
    expect(plan.rejected[0].rule).toBe('accepted_locked');
  });

  it('unlocks an accepted premise targeted by a contradiction', () => {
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

  it('applies a withdrawal with the proposed status and marks it as a withdrawal', () => {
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

  it('suspends a withdrawn premise with no proposed status', () => {
    const registry = [premise({ id: 'p1', status: 'accepted' })];
    const plan = planPremiseChanges(
      registry,
      output({ retraction: { premiseId: 'p1', reason: "j'ai changé d'avis" } }),
    );
    expect(plan.updates).toEqual([
      { id: 'p1', status: 'suspended', reason: "j'ai changé d'avis", retracted: true },
    ]);
  });

  it('ignores a withdrawal that targets a non-accepted premise', () => {
    const registry = [premise({ id: 'p1', status: 'suspended' })];
    const plan = planPremiseChanges(registry, output({ retraction: { premiseId: 'p1', reason: 'r' } }));
    expect(plan.updates).toHaveLength(0);
    expect(plan.rejected[0].rule).toBe('retraction_target_not_accepted');
  });

  it('refuses to let the model create a step premise itself', () => {
    const plan = planPremiseChanges(
      [],
      output({ premises: [proposal({ text: ' p2 ' }), proposal({ text: 'autre' })] }),
      ['P2'],
    );
    expect(plan.creates.map((c) => c.text)).toEqual(['autre']);
    expect(plan.rejected[0].rule).toBe('step_premise_reserved');
  });

  it('allows going from rejected_unjustified to rejected_justified', () => {
    const registry = [premise({ id: 'p1', status: 'rejected_unjustified' })];
    const plan = planPremiseChanges(
      registry,
      output({ premises: [proposal({ id: 'p1', status: 'rejected_justified', reason: 'r' })] }),
    );
    expect(plan.updates[0].status).toBe('rejected_justified');
  });
});

describe('depthOf', () => {
  it('counts the length of the parentId chain', () => {
    const registry = [
      premise({ id: 'a' }),
      premise({ id: 'b', parentId: 'a' }),
      premise({ id: 'c', parentId: 'b' }),
    ];
    expect(depthOf('a', registry)).toBe(0);
    expect(depthOf('c', registry)).toBe(2);
  });

  it('terminates even with a cycle', () => {
    const registry = [premise({ id: 'a', parentId: 'b' }), premise({ id: 'b', parentId: 'a' })];
    expect(depthOf('a', registry)).toBeLessThanOrEqual(2);
  });
});

describe('decideStep', () => {
  const base = { map, currentStepId: 's1', targetPremiseId: null, contradiction: false, hiddenPremiseRaised: false };

  it('advances when the step premise is accepted', () => {
    const after = [premise({ id: 'p1', stepId: 's1', status: 'accepted' })];
    const decision = decideStep({ ...base, registryBefore: [], registryAfter: after });
    expect(decision).toEqual({ advanced: true, nextStepId: 's2', blocked: false });
  });

  it('does not advance while the step premise is pending', () => {
    const after = [premise({ id: 'p1', stepId: 's1' })];
    expect(decideStep({ ...base, registryBefore: [], registryAfter: after }).advanced).toBe(false);
  });

  it('does not advance during a contradiction turn', () => {
    const after = [premise({ id: 'p1', stepId: 's1', status: 'accepted' })];
    const decision = decideStep({ ...base, contradiction: true, registryBefore: [], registryAfter: after });
    expect(decision.advanced).toBe(false);
  });

  it('does not advance during a turn that raises a hidden premise', () => {
    const after = [premise({ id: 'p1', stepId: 's1', status: 'accepted' })];
    const decision = decideStep({ ...base, hiddenPremiseRaised: true, registryBefore: [], registryAfter: after });
    expect(decision.advanced).toBe(false);
  });

  it('does not advance during a turn whose subject is a coherence issue', () => {
    const after = [premise({ id: 'p1', stepId: 's1', status: 'accepted' })];
    const decision = decideStep({ ...base, coherenceIssueRaised: true, registryBefore: [], registryAfter: after });
    expect(decision.advanced).toBe(false);
  });

  describe('inference contested without a reason', () => {
    const contested = premise({ id: 'p1', stepId: 's1', status: 'rejected_justified', reason: 'r', inference: 'contested_unjustified' });

    it('does not advance on the turn where the contest appears (the reason is asked for)', () => {
      const before = [premise({ id: 'p1', stepId: 's1' })];
      expect(decideStep({ ...base, registryBefore: before, registryAfter: [contested] }).advanced).toBe(false);
    });

    it('advances on the next turn if no reason came', () => {
      expect(decideStep({ ...base, registryBefore: [contested], registryAfter: [contested] }).advanced).toBe(true);
    });
  });

  it('ends the chain after the last step', () => {
    const after = [premise({ id: 'p2', stepId: 's2', status: 'suspended' })];
    const decision = decideStep({ ...base, currentStepId: 's2', registryBefore: [], registryAfter: after });
    expect(decision).toEqual({ advanced: true, nextStepId: null, blocked: false });
  });

  describe('unjustified rejection', () => {
    it('does not advance on the turn where the rejection appears (the justification is asked for)', () => {
      const before = [premise({ id: 'p1', stepId: 's1' })];
      const after = [premise({ id: 'p1', stepId: 's1', status: 'rejected_unjustified' })];
      expect(decideStep({ ...base, registryBefore: before, registryAfter: after }).advanced).toBe(false);
    });

    it('advances on the next turn if no reason came', () => {
      const before = [premise({ id: 'p1', stepId: 's1', status: 'rejected_unjustified' })];
      const after = [premise({ id: 'p1', stepId: 's1', status: 'rejected_unjustified' })];
      expect(decideStep({ ...base, registryBefore: before, registryAfter: after }).advanced).toBe(true);
    });
  });

  describe('pending sub-premises', () => {
    const after = [
      premise({ id: 'p1', stepId: 's1', status: 'rejected_justified', reason: 'r' }),
      premise({ id: 'r1', parentId: 'p1' }),
      premise({ id: 'other' }),
    ];

    it('does not advance while a reason is under examination', () => {
      const decision = decideStep({ ...base, targetPremiseId: 'r1', registryBefore: [], registryAfter: after });
      expect(decision).toEqual({ advanced: false, nextStepId: 's1', blocked: false });
    });

    it('reports a blocked step when the conversation goes elsewhere', () => {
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

  it('gives priority to the contradiction', () => {
    const decision = { advanced: true, nextStepId: 's2', blocked: false };
    expect(computeOutcome({ contradiction: true, stepMismatch: false, decision, plan: empty })).toBe('contradiction_flagged');
  });

  it('distinguishes step advance from end of chain', () => {
    expect(computeOutcome({ contradiction: false, stepMismatch: false, decision: { ...stay, advanced: true, nextStepId: 's2' }, plan: empty })).toBe('step_advanced');
    expect(computeOutcome({ contradiction: false, stepMismatch: false, decision: { ...stay, advanced: true, nextStepId: null }, plan: empty })).toBe('chain_finished');
  });

  it('ranks the hidden premise right after the contradiction', () => {
    const plan = {
      creates: [{ text: 't', author: 'user' as const, kind: 'implicit' as const, status: 'pending' as const, reason: null, parentId: null }],
      updates: [],
      rejected: [],
    };
    expect(computeOutcome({ contradiction: false, stepMismatch: false, decision: stay, plan })).toBe('hidden_premise_raised');
    expect(computeOutcome({ contradiction: true, stepMismatch: false, decision: stay, plan })).toBe('contradiction_flagged');
  });

  it('places the coherence issue right after the contradiction', () => {
    const decision = { advanced: true, nextStepId: 's2', blocked: false };
    expect(
      computeOutcome({ contradiction: false, stepMismatch: true, decision, plan: empty, coherenceSubject: 'dependency_cycle' }),
    ).toBe('dependency_cycle');
    expect(
      computeOutcome({ contradiction: true, stepMismatch: false, decision, plan: empty, coherenceSubject: 'dependency_cycle' }),
    ).toBe('contradiction_flagged');
  });

  it('returns no_change when nothing moves', () => {
    expect(computeOutcome({ contradiction: false, stepMismatch: false, decision: stay, plan: empty })).toBe('no_change');
  });
});

describe('detectStepMismatch', () => {
  const advanced = { advanced: true, nextStepId: 's2', blocked: false };
  const stay = { advanced: false, nextStepId: 's1', blocked: false };

  it('no mismatch when the model moves on and the code advances', () => {
    expect(detectStepMismatch({ nextStepId: 's2', decision: advanced, targetPremiseId: 's2' })).toBe(false);
  });

  it('no mismatch when neither advances', () => {
    expect(detectStepMismatch({ nextStepId: 's2', decision: stay, targetPremiseId: 'p1' })).toBe(false);
  });

  it('mismatch when the code advances but the message still targets the old premise', () => {
    expect(detectStepMismatch({ nextStepId: 's2', decision: advanced, targetPremiseId: 'p1' })).toBe(true);
  });

  it('mismatch when the model moves on but the code does not advance', () => {
    expect(detectStepMismatch({ nextStepId: 's2', decision: stay, targetPremiseId: 's2' })).toBe(true);
  });

  it('never a mismatch at the last step (no next step)', () => {
    expect(detectStepMismatch({ nextStepId: null, decision: stay, targetPremiseId: 'p2' })).toBe(false);
  });

  it('step_mismatch comes after the contradiction in the outcomes', () => {
    const plan = { creates: [], updates: [], rejected: [] };
    expect(computeOutcome({ contradiction: false, stepMismatch: true, decision: advanced, plan })).toBe('step_mismatch');
    expect(computeOutcome({ contradiction: true, stepMismatch: true, decision: advanced, plan })).toBe('contradiction_flagged');
  });
});
