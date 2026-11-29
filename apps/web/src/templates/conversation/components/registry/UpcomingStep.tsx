import { joinLabels, type StepStateDto } from '@app/shared';
import { Pill } from '@/components/pill';
import { interpolate } from '@/utils/content';
import { CONVERSATION_CONTENT } from '../../content';
import { stepRole } from './premises';
import styles from './registry.module.css';

const content = CONVERSATION_CONTENT.registry;

// A step of the chain not reached yet: its premise, and what already prevents deducing it.
export default function UpcomingStep({ step }: { step: StepStateDto }) {
  const blockReasons = step.blockedBy.map((b) => interpolate(content.blockReason[b.status], { step: b.stepId }));

  return (
    <li>
      <div className={styles.premise}>
        <div className={styles.meta}>
          <span className={styles.label}>{step.id}</span>
          <Pill tone="neutral" icon="○">
            {content.upcoming}
          </Pill>
          <span className={styles.role}>{stepRole(step)}</span>
        </div>
        <p className={styles.text}>{step.premise}</p>
        {step.dependsOn.length > 0 && (
          <p className={styles.note}>{interpolate(content.dependsOn, { labels: joinLabels(step.dependsOn) })}</p>
        )}
        {blockReasons.length > 0 && (
          <p className={styles.blockedNote}>{interpolate(content.blocked, { reasons: joinLabels(blockReasons) })}</p>
        )}
      </div>
    </li>
  );
}
