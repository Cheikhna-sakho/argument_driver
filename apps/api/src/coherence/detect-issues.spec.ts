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

// "c dépend de a et b"
const dep = (premiseId: string, bases: string[], status: DependencyStatus = 'confirmed'): DependencyEdge[] =>
  bases.map((baseId) => ({ premiseId, baseId, status }));

const types = (premises: CoherencePremise[], edges: DependencyEdge[]) =>
  detectIssues(premises, edges).map((i) => i.type);

describe('detectIssues', () => {
  it('ne signale rien pour une chaîne cohérente', () => {
    expect(types([p('a', 'accepted'), p('b', 'accepted'), p('c', 'accepted')], dep('c', ['a', 'b']))).toEqual([]);
  });

  it("ne signale rien tant qu'une base est encore pending", () => {
    expect(types([p('a', 'pending'), p('c', 'accepted')], dep('c', ['a']))).toEqual([]);
  });

  describe('broken_dependency', () => {
    it('conclusion acceptée avec une base rejetée', () => {
      const issues = detectIssues(
        [p('a', 'accepted'), p('b', 'rejected_justified'), p('c', 'accepted')],
        dep('c', ['a', 'b']),
      );
      expect(issues).toEqual([
        { key: 'broken_dependency:c', type: 'broken_dependency', premiseIds: ['c', 'b'] },
      ]);
    });

    it('vaut aussi pour une base rejetée sans motif', () => {
      expect(types([p('b', 'rejected_unjustified'), p('c', 'accepted')], dep('c', ['b']))).toEqual([
        'broken_dependency',
      ]);
    });
  });

  describe('rejected_conclusion', () => {
    it('conclusion rejetée alors que toutes ses bases sont acceptées', () => {
      expect(
        types([p('a', 'accepted'), p('b', 'accepted'), p('c', 'rejected_justified')], dep('c', ['a', 'b'])),
      ).toEqual(['rejected_conclusion']);
    });

    it('levée si la déduction est contestée, avec ou sans motif', () => {
      for (const inference of ['contested_justified', 'contested_unjustified'] as const) {
        expect(
          types([p('a', 'accepted'), p('c', 'rejected_justified', inference)], dep('c', ['a'])),
        ).toEqual([]);
      }
    });

    it("pas d'alerte si une seule base n'est pas acceptée", () => {
      expect(types([p('a', 'accepted'), p('b', 'pending'), p('c', 'rejected_justified')], dep('c', ['a', 'b']))).toEqual([]);
    });
  });

  describe('unpropagated_suspension', () => {
    it('conclusion acceptée avec une base suspendue', () => {
      expect(types([p('a', 'suspended'), p('c', 'accepted')], dep('c', ['a']))).toEqual(['unpropagated_suspension']);
    });

    it('conclusion rejetée avec une base suspendue (principe 4, dans les deux sens)', () => {
      expect(types([p('a', 'suspended'), p('c', 'rejected_justified')], dep('c', ['a']))).toEqual([
        'unpropagated_suspension',
      ]);
    });

    it('conclusion suspendue : rien à signaler', () => {
      expect(types([p('a', 'suspended'), p('c', 'suspended')], dep('c', ['a']))).toEqual([]);
    });

    it('cède la place à broken_dependency si une autre base est rejetée', () => {
      expect(
        types([p('a', 'suspended'), p('b', 'rejected_justified'), p('c', 'accepted')], dep('c', ['a', 'b'])),
      ).toEqual(['broken_dependency']);
    });
  });

  describe('statut des arêtes', () => {
    it('ignore une arête proposée, tant que la personne ne l’a pas confirmée', () => {
      expect(types([p('b', 'rejected_justified'), p('c', 'accepted')], dep('c', ['b'], 'proposed'))).toEqual([]);
    });

    it('ignore une arête refusée', () => {
      expect(types([p('b', 'rejected_justified'), p('c', 'accepted')], dep('c', ['b'], 'rejected'))).toEqual([]);
    });

    it('ne détecte pas de cycle formé par une arête proposée', () => {
      const edges = [...dep('a', ['b']), ...dep('b', ['a'], 'proposed')];
      expect(types([p('a', 'accepted'), p('b', 'accepted')], edges)).toEqual([]);
    });
  });

  it('trie par priorité : cycle avant les autres règles', () => {
    const premises = [p('x', 'accepted'), p('y', 'accepted'), p('b', 'rejected_justified'), p('c', 'accepted')];
    const edges = [...dep('c', ['b']), ...dep('x', ['y']), ...dep('y', ['x'])];
    expect(types(premises, edges)).toEqual(['dependency_cycle', 'broken_dependency']);
  });

  it('donne au cycle une clé indépendante du point de départ', () => {
    const premises = [p('a', 'accepted'), p('b', 'accepted')];
    const [issue] = detectIssues(premises, [...dep('a', ['b']), ...dep('b', ['a'])]);
    expect(issue.key).toBe('dependency_cycle:a,b');
  });
});

describe('findCycles', () => {
  const edges = (pairs: [string, string][]) => pairs.map(([premiseId, baseId]) => ({ premiseId, baseId }));

  it('trouve un cycle à deux (le texte dit vrai / le texte est vrai car inspiré)', () => {
    expect(findCycles(edges([['a', 'b'], ['b', 'a']])).map((c) => c.sort())).toEqual([['a', 'b']]);
  });

  it('trouve un cycle long', () => {
    const cycles = findCycles(edges([['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'a']]));
    expect(cycles).toHaveLength(1);
    expect(cycles[0].sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('trouve une prémisse qui dépend d’elle-même', () => {
    expect(findCycles(edges([['a', 'a']]))).toEqual([['a']]);
  });

  it('ne voit pas de cycle dans un graphe en losange', () => {
    expect(findCycles(edges([['d', 'b'], ['d', 'c'], ['b', 'a'], ['c', 'a']]))).toEqual([]);
  });

  it('sépare deux cycles indépendants', () => {
    expect(findCycles(edges([['a', 'b'], ['b', 'a'], ['x', 'y'], ['y', 'x']]))).toHaveLength(2);
  });
});
