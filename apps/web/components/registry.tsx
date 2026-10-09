import type { CoherenceIssueDto, PremiseDto } from '@app/shared';
import { buildTree, KIND_LABELS, premiseLabel, PremiseNode, STATUS_LABELS } from '../lib/premises';

interface Props {
  premises: PremiseDto[];
  changedIds: Set<string>;
  currentStepId: string | null;
  issues: CoherenceIssueDto[];
}

export function Registry({ premises, changedIds, currentStepId, issues }: Props) {
  const tree = buildTree(premises);
  const byId = new Map(premises.map((p) => [p.id, p]));
  // Prémisses concernées par un problème de cohérence encore ouvert
  const inIssue = new Set(issues.filter((i) => i.status === 'open').flatMap((i) => i.premiseIds));
  const ctx = { changedIds, currentStepId, byId, inIssue };
  return (
    <section className="registry">
      <h2>Registre</h2>
      {tree.length === 0 ? (
        <p className="muted">Aucune prémisse pour l&apos;instant.</p>
      ) : (
        <ul>
          {tree.map((node) => (
            <PremiseItem key={node.premise.id} node={node} ctx={ctx} />
          ))}
        </ul>
      )}
    </section>
  );
}

interface ItemContext {
  changedIds: Set<string>;
  currentStepId: string | null;
  byId: Map<string, PremiseDto>;
  inIssue: Set<string>;
}

function PremiseItem({ node, ctx }: { node: PremiseNode; ctx: ItemContext }) {
  const p = node.premise;
  const classes = ['premise', `status-${p.status}`];
  if (ctx.changedIds.has(p.id)) classes.push('changed');
  return (
    <li>
      <div className={classes.join(' ')}>
        <div className="premise-meta">
          <span className="badge">{STATUS_LABELS[p.status]}</span>
          {p.retracted && <span className="badge badge-retracted">retirée</span>}
          {ctx.inIssue.has(p.id) && <span className="badge badge-issue">incohérence</span>}
          <span className="author">{p.author === 'ai' ? 'IA' : 'toi'}</span>
          {p.kind && p.kind !== 'stated' && <span className={`kind kind-${p.kind}`}>{KIND_LABELS[p.kind]}</span>}
          {p.stepId && (
            <span className={p.stepId === ctx.currentStepId ? 'step step-current' : 'step'}>étape {p.stepId}</span>
          )}
        </div>
        <p className="premise-text">{p.text}</p>
        {p.reason && <p className="premise-reason">Raison : {p.reason}</p>}
        {p.dependsOn.length > 0 && (
          <p className="premise-deps">
            Dépend de :{' '}
            {p.dependsOn.map((d, i) => {
              const base = ctx.byId.get(d.baseId);
              return (
                <span key={d.baseId} className={`dep dep-${d.status}`}>
                  {i > 0 && ', '}
                  {base ? premiseLabel(base) : '?'}
                  {d.status === 'proposed' && ' (à confirmer)'}
                  {d.status === 'rejected' && ' (refusée)'}
                </span>
              );
            })}
          </p>
        )}
        {p.inference !== 'unchallenged' && (
          <p className="premise-reason">
            Déduction contestée{p.inference === 'contested_unjustified' ? ' sans motif' : ''}
            {p.inferenceReason ? ` : ${p.inferenceReason}` : ''}
          </p>
        )}
      </div>
      {node.children.length > 0 && (
        <ul className="children">
          {node.children.map((child) => (
            <PremiseItem key={child.premise.id} node={child} ctx={ctx} />
          ))}
        </ul>
      )}
    </li>
  );
}
