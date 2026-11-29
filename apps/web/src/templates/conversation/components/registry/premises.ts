import type { PremiseDto, StepStateDto } from '@app/shared';
import { CONVERSATION_CONTENT } from '../../content';

const content = CONVERSATION_CONTENT.registry.roles;

/** Role of a premise in the reasoning, computed from the registry. */
export function premiseRole(p: PremiseDto): string {
  if (p.stepId) return p.dependsOn.some((d) => d.status === 'confirmed') ? content.deduction : content.startingPoint;
  if (p.author === 'ai') return content.byExaminer;
  if (p.kind === 'implicit') return p.status === 'pending' ? content.implicitToConfirm : content.implicit;
  if (p.kind === 'factual') return content.factual;
  return content.stated;
}

export function stepRole(step: StepStateDto): string {
  return step.dependsOn.length > 0 ? content.deduction : content.startingPoint;
}

export interface PremiseNode {
  premise: PremiseDto;
  children: PremiseNode[];
}

/** Tree following parentId; a premise whose parent is not found becomes a root. */
export function buildTree(premises: PremiseDto[]): PremiseNode[] {
  const nodes = new Map(premises.map((p) => [p.id, { premise: p, children: [] as PremiseNode[] }]));
  const roots: PremiseNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.premise.parentId ? nodes.get(node.premise.parentId) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  return roots;
}

/** For each premise, the premises that depend on it (confirmed links only). */
export function dependentsByBase(premises: PremiseDto[]): Map<string, string[]> {
  const dependents = new Map<string, string[]>();
  for (const p of premises) {
    for (const d of p.dependsOn) {
      if (d.status === 'confirmed') dependents.set(d.baseId, [...(dependents.get(d.baseId) ?? []), p.id]);
    }
  }
  return dependents;
}
