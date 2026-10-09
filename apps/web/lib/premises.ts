import type { CoherenceIssueDto, PremiseDto, PremiseKind, PremiseStatus } from '@app/shared';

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

export const ISSUE_LABELS: Record<CoherenceIssueDto['type'], string> = {
  dependency_cycle: 'raisonnement circulaire',
  broken_dependency: 'conclusion acceptée malgré une base rejetée',
  rejected_conclusion: 'conclusion rejetée alors que ses bases sont acceptées',
  unpropagated_suspension: 'base suspendue, conclusion tranchée',
};

// Étiquette courte : l'étape pour une prémisse de la carte, sinon le début du texte
export function premiseLabel(p: PremiseDto): string {
  if (p.stepId) return p.stepId;
  return p.text.length > 40 ? `${p.text.slice(0, 40)}…` : p.text;
}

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
      old.retracted !== p.retracted ||
      old.inference !== p.inference ||
      JSON.stringify(old.dependsOn) !== JSON.stringify(p.dependsOn)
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
