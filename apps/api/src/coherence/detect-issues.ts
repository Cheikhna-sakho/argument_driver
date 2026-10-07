import type { PremiseStatus } from '@app/shared';

// Contrôle de cohérence structurelle : calculé par le code à partir du graphe des
// dépendances et des statuts. Seules les arêtes confirmées comptent.

export type InferenceStatus = 'unchallenged' | 'contested_justified' | 'contested_unjustified';
export type DependencyStatus = 'proposed' | 'confirmed' | 'rejected';

export interface CoherencePremise {
  id: string;
  status: PremiseStatus;
  inference: InferenceStatus;
}

export interface DependencyEdge {
  premiseId: string;
  baseId: string;
  status: DependencyStatus;
}

// Ordre = priorité : un seul sujet par message
export const ISSUE_TYPES = [
  'dependency_cycle',
  'broken_dependency',
  'rejected_conclusion',
  'unpropagated_suspension',
] as const;
export type IssueType = (typeof ISSUE_TYPES)[number];

export interface DetectedIssue {
  // Identité stable d'un tour à l'autre
  key: string;
  type: IssueType;
  // Règles 1 à 3 : [conclusion, ...bases en cause] ; cycle : les prémisses du cycle
  premiseIds: string[];
}

const isRejected = (s: PremiseStatus) => s === 'rejected_justified' || s === 'rejected_unjustified';

export function detectIssues(premises: CoherencePremise[], edges: DependencyEdge[]): DetectedIssue[] {
  const byId = new Map(premises.map((p) => [p.id, p]));
  const confirmed = edges.filter(
    (e) => e.status === 'confirmed' && byId.has(e.premiseId) && byId.has(e.baseId),
  );
  const basesOf = new Map<string, CoherencePremise[]>();
  for (const e of confirmed) {
    const list = basesOf.get(e.premiseId) ?? [];
    list.push(byId.get(e.baseId)!);
    basesOf.set(e.premiseId, list);
  }

  const issues: DetectedIssue[] = findCycles(confirmed).map((cycle) => ({
    key: `dependency_cycle:${[...cycle].sort().join(',')}`,
    type: 'dependency_cycle',
    premiseIds: cycle,
  }));

  for (const p of premises) {
    const bases = basesOf.get(p.id) ?? [];
    if (bases.length === 0) continue;
    const rejectedBases = bases.filter((b) => isRejected(b.status));
    const suspendedBases = bases.filter((b) => b.status === 'suspended');

    // 1. Conclusion acceptée alors qu'une de ses bases est rejetée
    if (p.status === 'accepted' && rejectedBases.length > 0) {
      issues.push(issue('broken_dependency', p.id, rejectedBases));
    }
    // 2. Conclusion rejetée alors que toutes ses bases sont acceptées, sans contester la déduction
    if (
      isRejected(p.status) &&
      bases.every((b) => b.status === 'accepted') &&
      p.inference === 'unchallenged'
    ) {
      issues.push(issue('rejected_conclusion', p.id, bases));
    }
    // 3. Une base est suspendue mais la conclusion est tranchée (dans un sens ou dans l'autre)
    if (
      (p.status === 'accepted' || isRejected(p.status)) &&
      suspendedBases.length > 0 &&
      rejectedBases.length === 0
    ) {
      issues.push(issue('unpropagated_suspension', p.id, suspendedBases));
    }
  }

  return issues.sort((a, b) => ISSUE_TYPES.indexOf(a.type) - ISSUE_TYPES.indexOf(b.type));
}

function issue(type: IssueType, premiseId: string, bases: CoherencePremise[]): DetectedIssue {
  return { key: `${type}:${premiseId}`, type, premiseIds: [premiseId, ...bases.map((b) => b.id)] };
}

// Composantes fortement connexes (Tarjan) : un cycle = composante de taille > 1,
// ou prémisse qui dépend d'elle-même
export function findCycles(edges: Pick<DependencyEdge, 'premiseId' | 'baseId'>[]): string[][] {
  const graph = new Map<string, string[]>();
  for (const e of edges) {
    graph.set(e.premiseId, [...(graph.get(e.premiseId) ?? []), e.baseId]);
    if (!graph.has(e.baseId)) graph.set(e.baseId, []);
  }

  let counter = 0;
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const cycles: string[][] = [];

  const visit = (node: string) => {
    index.set(node, counter);
    low.set(node, counter);
    counter++;
    stack.push(node);
    onStack.add(node);
    for (const next of graph.get(node)!) {
      if (!index.has(next)) {
        visit(next);
        low.set(node, Math.min(low.get(node)!, low.get(next)!));
      } else if (onStack.has(next)) {
        low.set(node, Math.min(low.get(node)!, index.get(next)!));
      }
    }
    if (low.get(node) === index.get(node)) {
      const component: string[] = [];
      let member: string;
      do {
        member = stack.pop()!;
        onStack.delete(member);
        component.push(member);
      } while (member !== node);
      const selfLoop = component.length === 1 && graph.get(node)!.includes(node);
      if (component.length > 1 || selfLoop) cycles.push(component.reverse());
    }
  };

  for (const node of graph.keys()) {
    if (!index.has(node)) visit(node);
  }
  return cycles;
}
