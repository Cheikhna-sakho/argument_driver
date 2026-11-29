import type { PremiseStatus } from '@app/shared';

// Structural coherence check: computed by the code from the dependency graph and the
// statuses. Only confirmed edges count.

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

// Order = priority: a single subject per message
export const ISSUE_TYPES = [
  'dependency_cycle',
  'broken_dependency',
  'rejected_conclusion',
  'unpropagated_suspension',
] as const;
export type IssueType = (typeof ISSUE_TYPES)[number];

export interface DetectedIssue {
  // Stable identity from one turn to the next
  key: string;
  type: IssueType;
  // Rules 1 to 3: [conclusion, ...bases involved]; cycle: the premises of the cycle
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

    // 1. Conclusion accepted while one of its bases is rejected
    if (p.status === 'accepted' && rejectedBases.length > 0) {
      issues.push(issue('broken_dependency', p.id, rejectedBases));
    }
    // 2. Conclusion rejected while all its bases are accepted, without contesting the inference
    if (
      isRejected(p.status) &&
      bases.every((b) => b.status === 'accepted') &&
      p.inference === 'unchallenged'
    ) {
      issues.push(issue('rejected_conclusion', p.id, bases));
    }
    // 3. A base is suspended but the conclusion is settled (one way or the other)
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

// Strongly connected components (Tarjan): a cycle = a component of size > 1,
// or a premise that depends on itself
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
