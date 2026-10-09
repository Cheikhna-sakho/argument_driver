import type { CoherenceIssueDto, PremiseDto } from '@app/shared';
import { buildCoherenceReport } from './report';

const premise = (id: string, overrides: Partial<PremiseDto> = {}): PremiseDto => ({
  id,
  text: id,
  author: 'user',
  kind: 'stated',
  status: 'pending',
  reason: null,
  parentId: null,
  stepId: null,
  retracted: false,
  dependsOn: [],
  inference: 'unchallenged',
  inferenceReason: null,
  createdAt: '',
  ...overrides,
});

const issue = (key: string, status: CoherenceIssueDto['status']): CoherenceIssueDto => ({
  key,
  type: 'broken_dependency',
  premiseIds: [],
  status,
  raisedCount: 1,
});

describe('buildCoherenceReport', () => {
  it('regroupe les prémisses par statut, retraits et déductions contestées', () => {
    const report = buildCoherenceReport(
      [
        premise('a', { status: 'accepted' }),
        premise('b', { status: 'rejected_justified' }),
        premise('c', { status: 'rejected_unjustified', inference: 'contested_unjustified' }),
        premise('d', { status: 'suspended', retracted: true }),
        premise('e', { status: 'rejected_justified', inference: 'contested_justified', inferenceReason: 'le lien ne suit pas' }),
      ],
      [],
    );
    expect(report.accepted).toEqual(['a']);
    expect(report.rejectedJustified).toEqual(['b', 'e']);
    expect(report.rejectedUnjustified).toEqual(['c']);
    expect(report.suspended).toEqual(['d']);
    expect(report.retracted).toEqual(['d']);
    expect(report.contestedInferences).toEqual([
      { premiseId: 'c', justified: false, reason: null },
      { premiseId: 'e', justified: true, reason: 'le lien ne suit pas' },
    ]);
  });

  it('sépare les incohérences maintenues, résolues et ouvertes', () => {
    const report = buildCoherenceReport([], [issue('k1', 'acknowledged'), issue('k2', 'resolved'), issue('k3', 'open')]);
    expect(report.acknowledgedIssues.map((i) => i.key)).toEqual(['k1']);
    expect(report.resolvedIssues.map((i) => i.key)).toEqual(['k2']);
    expect(report.openIssues.map((i) => i.key)).toEqual(['k3']);
  });
});
