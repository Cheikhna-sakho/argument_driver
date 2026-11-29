import type { PremiseDto } from '@app/shared';

/** Premises created or modified between two states of the registry. */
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
