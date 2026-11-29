import { type CoherenceIssueDto, type PremiseDto, premiseLabels, type StepStateDto } from '@app/shared';
import { CONVERSATION_CONTENT } from '../../content';
import PremiseItem, { type RegistryContext } from './PremiseItem';
import { buildTree, dependentsByBase } from './premises';
import styles from './registry.module.css';
import UpcomingStep from './UpcomingStep';

const content = CONVERSATION_CONTENT.registry;

type Props = {
  premises: PremiseDto[];
  steps: StepStateDto[];
  // Premises created or modified during the last turn
  changedIds: Set<string>;
  issues: CoherenceIssueDto[];
};

// Registry of the conversation: every premise with its status and its links, then the steps
// of the chain still to come.
export default function Registry({ premises, steps, changedIds, issues }: Props) {
  const labels = premiseLabels(premises);
  const context: RegistryContext = {
    label: (id) => labels.get(id) ?? content.unknownLabel,
    dependents: dependentsByBase(premises),
    changedIds,
    inIssue: new Set(issues.filter((i) => i.status === 'open').flatMap((i) => i.premiseIds)),
  };

  return (
    <section className={styles.registry}>
      <header className={styles.header}>
        <h2 className={styles.title}>{content.title}</h2>
        <span className={styles.hint}>{content.hint}</span>
      </header>
      <ul className={styles.list}>
        {buildTree(premises).map((node) => (
          <PremiseItem key={node.premise.id} node={node} context={context} />
        ))}
        {steps
          .filter((s) => s.state === 'upcoming')
          .map((step) => (
            <UpcomingStep key={step.id} step={step} />
          ))}
      </ul>
    </section>
  );
}
