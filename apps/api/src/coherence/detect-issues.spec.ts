import type { PremiseStatus } from '@app/shared';
import {
  CoherencePremise,
  DependencyEdge,
  DependencyStatus,
  detectIssues,
  findCycles,
  InferenceStatus,
} from './detect-issues';

const p = (
  id: string,
  status: PremiseStatus,
  inference: InferenceStatus = 'unchallenged',
): CoherencePremise => ({ id, status, inference });

// "c depends on a and b"
const dep = (premiseId: string, bases: string[], status: DependencyStatus = 'confirmed'): DependencyEdge[] =>
  bases.map((baseId) => ({ premiseId, baseId, status }));

const types = (premises: CoherencePremise[], edges: DependencyEdge[]) =>
  detectIssues(premises, edges).map((i) => i.type);

describe('detectIssues', () => {
  it('reports nothing for a coherent chain', () => {
    expect(types([p('a', 'accepted'), p('b', 'accepted'), p('c', 'accepted')], dep('c', ['a', 'b']))).toEqual([]);
  });

  it('reports nothing while a base is still pending', () => {
    expect(types([p('a', 'pending'), p('c', 'accepted')], dep('c', ['a']))).toEqual([]);
  });

  describe('broken_dependency', () => {
    it('accepted conclusion with a rejected base', () => {
      const issues = detectIssues(
        [p('a', 'accepted'), p('b', 'rejected_justified'), p('c', 'accepted')],
        dep('c', ['a', 'b']),
      );
      expect(issues).toEqual([
        { key: 'broken_dependency:c', type: 'broken_dependency', premiseIds: ['c', 'b'] },
      ]);
    });

    it('also holds for a base rejected without a reason', () => {
      expect(types([p('b', 'rejected_unjustified'), p('c', 'accepted')], dep('c', ['b']))).toEqual([
        'broken_dependency',
      ]);
    });
  });

  describe('rejected_conclusion', () => {
    it('rejected conclusion while all its bases are accepted', () => {
      expect(
        types([p('a', 'accepted'), p('b', 'accepted'), p('c', 'rejected_justified')], dep('c', ['a', 'b'])),
      ).toEqual(['rejected_conclusion']);
    });

    it('lifted if the inference is contested, with or without a reason', () => {
      for (const inference of ['contested_justified', 'contested_unjustified'] as const) {
        expect(
          types([p('a', 'accepted'), p('c', 'rejected_justified', inference)], dep('c', ['a'])),
        ).toEqual([]);
      }
    });

    it('no alert if a single base is not accepted', () => {
      expect(types([p('a', 'accepted'), p('b', 'pending'), p('c', 'rejected_justified')], dep('c', ['a', 'b']))).toEqual([]);
    });
  });

  describe('unpropagated_suspension', () => {
    it('accepted conclusion with a suspended base', () => {
      expect(types([p('a', 'suspended'), p('c', 'accepted')], dep('c', ['a']))).toEqual(['unpropagated_suspension']);
    });

    it('rejected conclusion with a suspended base (principle 4, both ways)', () => {
      expect(types([p('a', 'suspended'), p('c', 'rejected_justified')], dep('c', ['a']))).toEqual([
        'unpropagated_suspension',
      ]);
    });

    it('suspended conclusion: nothing to report', () => {
      expect(types([p('a', 'suspended'), p('c', 'suspended')], dep('c', ['a']))).toEqual([]);
    });

    it('yields to broken_dependency if another base is rejected', () => {
      expect(
        types([p('a', 'suspended'), p('b', 'rejected_justified'), p('c', 'accepted')], dep('c', ['a', 'b'])),
      ).toEqual(['broken_dependency']);
    });
  });

  describe('edge status', () => {
    it('ignores a proposed edge until the person has confirmed it', () => {
      expect(types([p('b', 'rejected_justified'), p('c', 'accepted')], dep('c', ['b'], 'proposed'))).toEqual([]);
    });

    it('ignores a refused edge', () => {
      expect(types([p('b', 'rejected_justified'), p('c', 'accepted')], dep('c', ['b'], 'rejected'))).toEqual([]);
    });

    it('does not detect a cycle formed by a proposed edge', () => {
      const edges = [...dep('a', ['b']), ...dep('b', ['a'], 'proposed')];
      expect(types([p('a', 'accepted'), p('b', 'accepted')], edges)).toEqual([]);
    });
  });

  it('sorts by priority: cycle before the other rules', () => {
    const premises = [p('x', 'accepted'), p('y', 'accepted'), p('b', 'rejected_justified'), p('c', 'accepted')];
    const edges = [...dep('c', ['b']), ...dep('x', ['y']), ...dep('y', ['x'])];
    expect(types(premises, edges)).toEqual(['dependency_cycle', 'broken_dependency']);
  });

  it('gives the cycle a key independent of the starting point', () => {
    const premises = [p('a', 'accepted'), p('b', 'accepted')];
    const [issue] = detectIssues(premises, [...dep('a', ['b']), ...dep('b', ['a'])]);
    expect(issue.key).toBe('dependency_cycle:a,b');
  });
});

describe('findCycles', () => {
  const edges = (pairs: [string, string][]) => pairs.map(([premiseId, baseId]) => ({ premiseId, baseId }));

  it('finds a two-premise cycle (the text is truthful / the text is true because inspired)', () => {
    expect(findCycles(edges([['a', 'b'], ['b', 'a']])).map((c) => c.sort())).toEqual([['a', 'b']]);
  });

  it('finds a long cycle', () => {
    const cycles = findCycles(edges([['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'a']]));
    expect(cycles).toHaveLength(1);
    expect(cycles[0].sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('finds a premise that depends on itself', () => {
    expect(findCycles(edges([['a', 'a']]))).toEqual([['a']]);
  });

  it('sees no cycle in a diamond-shaped graph', () => {
    expect(findCycles(edges([['d', 'b'], ['d', 'c'], ['b', 'a'], ['c', 'a']]))).toEqual([]);
  });

  it('separates two independent cycles', () => {
    expect(findCycles(edges([['a', 'b'], ['b', 'a'], ['x', 'y'], ['y', 'x']]))).toHaveLength(2);
  });
});
