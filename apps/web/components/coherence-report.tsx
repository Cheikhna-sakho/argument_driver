import type { CoherenceIssueDto, CoherenceReportDto, PremiseDto } from '@app/shared';
import { ISSUE_LABELS, premiseLabels } from '../lib/premises';

interface Props {
  report: CoherenceReportDto;
  premises: PremiseDto[];
}

export function CoherenceReport({ report, premises }: Props) {
  const byId = new Map(premises.map((p) => [p.id, p]));
  const labels = premiseLabels(premises);
  const list = (ids: string[]) =>
    ids.length === 0 ? (
      <span className="muted">aucune</span>
    ) : (
      <ul>
        {ids.map((id) => (
          <li key={id}>{byId.get(id)?.text ?? id}</li>
        ))}
      </ul>
    );
  const issues = (items: CoherenceIssueDto[]) =>
    items.length === 0 ? (
      <span className="muted">aucune</span>
    ) : (
      <ul>
        {items.map((i) => (
          <li key={i.key}>
            {ISSUE_LABELS[i.type]} :{' '}
            {i.premiseIds.map((id) => labels.get(id) ?? id).join(', ')}
          </li>
        ))}
      </ul>
    );

  return (
    <section className="report">
      <h2>Bilan de cohérence</h2>
      <p className="muted">
        Ce bilan dit si tes positions tiennent ensemble, pas si elles sont vraies : un ensemble cohérent peut reposer
        sur des prémisses fausses.
      </p>
      <h3>Acceptées</h3>
      {list(report.accepted)}
      <h3>Rejetées avec une raison</h3>
      {list(report.rejectedJustified)}
      <h3>Rejets non motivés (ne réfutent pas l&apos;étape)</h3>
      {list(report.rejectedUnjustified)}
      <h3>Suspendues</h3>
      {list(report.suspended)}
      {report.retracted.length > 0 && (
        <>
          <h3>Retirées après acceptation</h3>
          {list(report.retracted)}
        </>
      )}
      <h3>Déductions contestées</h3>
      {report.contestedInferences.length === 0 ? (
        <span className="muted">aucune</span>
      ) : (
        <ul>
          {report.contestedInferences.map((c) => (
            <li key={c.premiseId}>
              {byId.get(c.premiseId)?.text ?? c.premiseId} —{' '}
              {c.justified ? `contestée : ${c.reason ?? ''}` : 'contestée sans motif (non réfutée)'}
            </li>
          ))}
        </ul>
      )}
      <h3>Incohérences maintenues sciemment</h3>
      {issues(report.acknowledgedIssues)}
      <h3>Incohérences encore ouvertes</h3>
      {issues(report.openIssues)}
      <h3>Incohérences résolues</h3>
      {issues(report.resolvedIssues)}
    </section>
  );
}
