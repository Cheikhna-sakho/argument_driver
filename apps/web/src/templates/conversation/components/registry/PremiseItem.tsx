import { joinLabels } from '@app/shared';
import { StatusPill } from '@/components/pill';
import { interpolate, pluralize } from '@/utils/content';
import { CONVERSATION_CONTENT } from '../../content';
import { type PremiseNode, premiseRole } from './premises';
import styles from './registry.module.css';

const content = CONVERSATION_CONTENT.registry;

// What every premise of the tree needs from the whole registry.
export type RegistryContext = {
  label: (premiseId: string) => string;
  dependents: Map<string, string[]>;
  changedIds: Set<string>;
  inIssue: Set<string>;
};

// A premise of the registry, with the premises given as the reason of its rejection under it.
export default function PremiseItem({ node, context }: { node: PremiseNode; context: RegistryContext }) {
  const p = node.premise;
  const { label } = context;
  // A link the person refused is not shown; a link still to confirm is marked as such
  const bases = p.dependsOn
    .filter((d) => d.status !== 'rejected')
    .map((d) => (d.status === 'proposed' ? interpolate(content.toConfirm, { label: label(d.baseId) }) : label(d.baseId)));
  const dependents = (context.dependents.get(p.id) ?? []).map(label);

  return (
    <li>
      <div className={context.changedIds.has(p.id) ? styles.changedPremise : styles.premise}>
        <div className={styles.meta}>
          <span className={styles.label}>{label(p.id)}</span>
          <StatusPill status={p.status} />
          {p.retracted && <span className={styles.tag}>{content.retracted}</span>}
          {context.inIssue.has(p.id) && <span className={styles.issueTag}>{content.issue}</span>}
          <span className={styles.role}>{premiseRole(p)}</span>
        </div>
        <p className={styles.text}>{p.text}</p>
        {/* The reason of a justified rejection is a premise of its own, shown under this one */}
        {p.reason && p.status !== 'rejected_justified' && (
          <p className={styles.note}>{interpolate(content.reason, { reason: p.reason })}</p>
        )}
        {p.parentId && (
          <p className={styles.note}>{interpolate(content.rejectionReasonOf, { label: label(p.parentId) })}</p>
        )}
        {bases.length > 0 && (
          <p className={styles.note}>{interpolate(content.dependsOn, { labels: joinLabels(bases) })}</p>
        )}
        {dependents.length > 0 && (
          <p className={styles.note}>
            {interpolate(pluralize(dependents.length, content.dependents), { labels: joinLabels(dependents) })}
          </p>
        )}
        {p.inference !== 'unchallenged' && (
          <p className={styles.note}>
            {interpolate(content.contested, {
              unjustified: p.inference === 'contested_unjustified' ? content.contestedUnjustified : '',
              reason: p.inferenceReason ? interpolate(content.contestedReason, { reason: p.inferenceReason }) : '',
            })}
          </p>
        )}
      </div>
      {node.children.length > 0 && (
        <ul className={styles.children}>
          {node.children.map((child) => (
            <PremiseItem key={child.premise.id} node={child} context={context} />
          ))}
        </ul>
      )}
    </li>
  );
}
