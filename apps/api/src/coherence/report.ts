import type { CoherenceIssueDto, CoherenceReportDto, PremiseDto } from '@app/shared';

// Bilan déterministe : regroupe le registre et la mémoire des problèmes, sans rien juger
export function buildCoherenceReport(premises: PremiseDto[], issues: CoherenceIssueDto[]): CoherenceReportDto {
  const ids = (predicate: (p: PremiseDto) => boolean) => premises.filter(predicate).map((p) => p.id);
  const byStatus = (status: CoherenceIssueDto['status']) => issues.filter((i) => i.status === status);
  return {
    accepted: ids((p) => p.status === 'accepted'),
    rejectedJustified: ids((p) => p.status === 'rejected_justified'),
    rejectedUnjustified: ids((p) => p.status === 'rejected_unjustified'),
    suspended: ids((p) => p.status === 'suspended'),
    retracted: ids((p) => p.retracted),
    contestedInferences: premises
      .filter((p) => p.inference !== 'unchallenged')
      .map((p) => ({ premiseId: p.id, justified: p.inference === 'contested_justified', reason: p.inferenceReason })),
    acknowledgedIssues: byStatus('acknowledged'),
    resolvedIssues: byStatus('resolved'),
    openIssues: byStatus('open'),
  };
}
