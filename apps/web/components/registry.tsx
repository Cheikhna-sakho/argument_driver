import type { PremiseDto } from '@app/shared';
import { buildTree, KIND_LABELS, PremiseNode, STATUS_LABELS } from '../lib/premises';

interface Props {
  premises: PremiseDto[];
  changedIds: Set<string>;
  currentStepId: string | null;
}

export function Registry({ premises, changedIds, currentStepId }: Props) {
  const tree = buildTree(premises);
  return (
    <section className="registry">
      <h2>Registre</h2>
      {tree.length === 0 ? (
        <p className="muted">Aucune prémisse pour l&apos;instant.</p>
      ) : (
        <ul>
          {tree.map((node) => (
            <PremiseItem key={node.premise.id} node={node} changedIds={changedIds} currentStepId={currentStepId} />
          ))}
        </ul>
      )}
    </section>
  );
}

function PremiseItem({
  node,
  changedIds,
  currentStepId,
}: { node: PremiseNode } & Omit<Props, 'premises'>) {
  const p = node.premise;
  const classes = ['premise', `status-${p.status}`];
  if (changedIds.has(p.id)) classes.push('changed');
  return (
    <li>
      <div className={classes.join(' ')}>
        <div className="premise-meta">
          <span className="badge">{STATUS_LABELS[p.status]}</span>
          {p.retracted && <span className="badge badge-retracted">retirée</span>}
          <span className="author">{p.author === 'ai' ? 'IA' : 'toi'}</span>
          {p.kind && p.kind !== 'stated' && <span className={`kind kind-${p.kind}`}>{KIND_LABELS[p.kind]}</span>}
          {p.stepId && (
            <span className={p.stepId === currentStepId ? 'step step-current' : 'step'}>
              étape {p.stepId}
            </span>
          )}
        </div>
        <p className="premise-text">{p.text}</p>
        {p.reason && <p className="premise-reason">Raison : {p.reason}</p>}
      </div>
      {node.children.length > 0 && (
        <ul className="children">
          {node.children.map((child) => (
            <PremiseItem key={child.premise.id} node={child} changedIds={changedIds} currentStepId={currentStepId} />
          ))}
        </ul>
      )}
    </li>
  );
}
