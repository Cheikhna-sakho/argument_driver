import type { ModuleMap, PremiseDto, StepStateDto } from '@app/shared';

// Avancement de la chaîne, étape par étape, à partir de la carte et du registre
export function stepStates(map: ModuleMap, currentStepId: string | null, premises: PremiseDto[]): StepStateDto[] {
  const currentIndex = currentStepId === null ? map.steps.length : map.steps.findIndex((s) => s.id === currentStepId);
  const statusOf = (stepId: string) => premises.find((p) => p.stepId === stepId)?.status ?? null;
  return map.steps.map((step, i) => ({
    id: step.id,
    index: i + 1,
    premise: step.premise,
    dependsOn: step.dependsOn,
    state: i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'upcoming',
    status: statusOf(step.id),
    blockedBy: step.dependsOn.flatMap((stepId) => {
      const status = statusOf(stepId);
      return status === 'rejected_justified' || status === 'rejected_unjustified' || status === 'suspended'
        ? [{ stepId, status }]
        : [];
    }),
  }));
}
