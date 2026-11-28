import type { CoherenceIssueDto, PremiseDto, StepStateDto } from '@app/shared';
import {
  buildTree,
  joinLabels,
  premiseLabels,
  premiseRole,
  PremiseNode,
  stepRole,
} from '../lib/premises';
import { StatusPill } from './status-pill';

interface Props {
  premises: PremiseDto[];
  steps: StepStateDto[];
  changedIds: Set<string>;
  issues: CoherenceIssueDto[];
}

interface Ctx {
  labels: Map<string, string>;
  byId: Map<string, PremiseDto>;
  dependents: Map<string, string[]>;
  changedIds: Set<string>;
  inIssue: Set<string>;
}

const BLOCK_REASON = {
  rejected_justified: 'est rejetée',
  rejected_unjustified: 'est rejetée',
  suspended: 'est suspendue',
} as const;

export function Registry({ premises, steps, changedIds, issues }: Props) {
  const labels = premiseLabels(premises);
  const dependents = new Map<string, string[]>();
  for (const p of premises) {
    for (const d of p.dependsOn) {
      if (d.status === 'confirmed') dependents.set(d.baseId, [...(dependents.get(d.baseId) ?? []), p.id]);
    }
  }
  const ctx: Ctx = {
    labels,
    byId: new Map(premises.map((p) => [p.id, p])),
    dependents,
    changedIds,
    inIssue: new Set(issues.filter((i) => i.status === 'open').flatMap((i) => i.premiseIds)),
  };
  const upcoming = steps.filter((s) => s.state === 'upcoming');

  return (
    <section className="card registry">
      <header className="registry-header">
        <h2>Registre</h2>
        <span className="hint">Fond jaune : modifié à ce tour</span>
      </header>
      <ul className="premise-list">
        {buildTree(premises).map((node) => (
          <PremiseItem key={node.premise.id} node={node} ctx={ctx} />
        ))}
        {upcoming.map((s) => (
          <li key={s.id}>
            <div className="premise premise-upcoming">
              <div className="premise-meta">
                <span className="premise-label">{s.id}</span>
                <span className="status-pill status-upcoming">○ À venir</span>
                <span className="role">{stepRole(s)}</span>
              </div>
              <p className="premise-text">{s.premise}</p>
              {s.dependsOn.length > 0 && <p className="premise-note">Dépend de {joinLabels(s.dependsOn)}</p>}
              {s.blockedBy.length > 0 && (
                <p className="premise-note blocked">
                  Ne peut pas être déduite tant que{' '}
                  {s.blockedBy.map((b, i) => (
                    <span key={b.stepId}>
                      {i > 0 && (i === s.blockedBy.length - 1 ? ' et ' : ', ')}
                      {b.stepId} {BLOCK_REASON[b.status]}
                    </span>
                  ))}
                  .
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PremiseItem({ node, ctx }: { node: PremiseNode; ctx: Ctx }) {
  const p = node.premise;
  const label = (id: string) => ctx.labels.get(id) ?? '?';
  const bases = p.dependsOn.filter((d) => d.status !== 'rejected');
  const dependents = ctx.dependents.get(p.id) ?? [];
  const classes = ['premise'];
  if (ctx.changedIds.has(p.id)) classes.push('changed');
  return (
    <li>
      <div className={classes.join(' ')}>
        <div className="premise-meta">
          <span className="premise-label">{label(p.id)}</span>
          <StatusPill status={p.status} />
          {p.retracted && <span className="tag">retirée</span>}
          {ctx.inIssue.has(p.id) && <span className="tag tag-issue">incohérence</span>}
          <span className="role">{premiseRole(p)}</span>
        </div>
        <p className="premise-text">{p.text}</p>
        {p.reason && p.status !== 'rejected_justified' && <p className="premise-note">Raison : {p.reason}</p>}
        {p.parentId && <p className="premise-note">Raison du rejet de {label(p.parentId)}</p>}
        {bases.length > 0 && (
          <p className="premise-note">
            Dépend de{' '}
            {joinLabels(bases.map((d) => (d.status === 'proposed' ? `${label(d.baseId)} (à confirmer)` : label(d.baseId))))}
          </p>
        )}
        {dependents.length > 0 && (
          <p className="premise-note">
            {joinLabels(dependents.map(label))} en {dependents.length > 1 ? 'dépendent' : 'dépend'}
          </p>
        )}
        {p.inference !== 'unchallenged' && (
          <p className="premise-note">
            Déduction contestée{p.inference === 'contested_unjustified' ? ' sans motif' : ''}
            {p.inferenceReason ? ` : ${p.inferenceReason}` : ''}
          </p>
        )}
      </div>
      {node.children.length > 0 && (
        <ul className="premise-children">
          {node.children.map((child) => (
            <PremiseItem key={child.premise.id} node={child} ctx={ctx} />
          ))}
        </ul>
      )}
    </li>
  );
}
