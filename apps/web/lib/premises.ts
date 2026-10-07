import type { PremiseDto, PremiseKind, PremiseStatus } from '@app/shared';

export const STATUS_LABELS: Record<PremiseStatus, string> = {
  pending: 'en attente',
  accepted: 'acceptée',
  rejected_justified: 'rejet justifié',
  rejected_unjustified: 'rejet non motivé',
  suspended: 'suspendue',
};

export const KIND_LABELS: Record<PremiseKind, string> = {
  stated: 'dite',
  implicit: 'implicite',
  factual: 'fait',
};

// Prémisses créées ou modifiées entre deux états du registre
export function changedPremiseIds(before: PremiseDto[], after: PremiseDto[]): Set<string> {
  const previous = new Map(before.map((p) => [p.id, p]));
  const changed = new Set<string>();
  for (const p of after) {
    const old = previous.get(p.id);
    if (
      !old ||
      old.status !== p.status ||
      old.reason !== p.reason ||
      old.retracted !== p.retracted
    ) {
      changed.add(p.id);
    }
  }
  return changed;
}

export interface PremiseNode {
  premise: PremiseDto;
  children: PremiseNode[];
}

// Arbre suivant parentId ; une prémisse dont le parent est introuvable devient une racine
export function buildTree(premises: PremiseDto[]): PremiseNode[] {
  const nodes = new Map(premises.map((p) => [p.id, { premise: p, children: [] as PremiseNode[] }]));
  const roots: PremiseNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.premise.parentId ? nodes.get(node.premise.parentId) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  return roots;
}
