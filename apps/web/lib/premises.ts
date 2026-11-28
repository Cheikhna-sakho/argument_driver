import type { CoherenceIssueDto, PremiseDto, PremiseStatus, StepStateDto } from '@app/shared';

export const STATUS_LABELS: Record<PremiseStatus, string> = {
  pending: 'En attente',
  accepted: 'Acceptée',
  rejected_justified: 'Rejetée, avec raison',
  rejected_unjustified: 'Rejet non motivé',
  suspended: 'Suspendue',
};

export const ISSUE_LABELS: Record<CoherenceIssueDto['type'], string> = {
  dependency_cycle: 'raisonnement circulaire',
  broken_dependency: 'conclusion acceptée malgré une base rejetée',
  rejected_conclusion: 'conclusion rejetée alors que ses bases sont acceptées',
  unpropagated_suspension: 'base suspendue, conclusion tranchée',
};

export { joinLabels, premiseLabels } from '@app/shared';

const confirmedBases = (p: PremiseDto) => p.dependsOn.filter((d) => d.status === 'confirmed');

// Rôle d'une prémisse dans le raisonnement, calculé à partir du registre
export function premiseRole(p: PremiseDto): string {
  if (p.stepId) return confirmedBases(p).length > 0 ? 'Déduction' : 'Point de départ';
  if (p.author === 'ai') return "Avancée par l'examinateur";
  if (p.kind === 'implicit') return p.status === 'pending' ? 'Implicite, à confirmer' : 'Implicite';
  if (p.kind === 'factual') return 'Affirmation de fait';
  return 'Dite par toi';
}

export function stepRole(step: StepStateDto): string {
  return step.dependsOn.length > 0 ? 'Déduction' : 'Point de départ';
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
