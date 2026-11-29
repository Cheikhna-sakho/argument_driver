import type { StepStateDto } from '@app/shared';
import { interpolate } from '@/utils/content';
import { CONVERSATION_CONTENT } from '../../content';
import styles from './step-pills.module.css';

const content = CONVERSATION_CONTENT.steps;

// Accepted is the look of a done step: only the other answers change it.
function answerClass(step: StepStateDto): string {
  if (step.status === 'rejected_justified' || step.status === 'rejected_unjustified') return styles.rejected;
  if (step.status === 'suspended') return styles.suspended;
  return '';
}

const stateClass: Record<StepStateDto['state'], string> = {
  done: styles.done,
  current: styles.current,
  upcoming: '',
};

// Progress along the chain of the module: one numbered pill per step.
export default function StepPills({ steps }: { steps: StepStateDto[] }) {
  const current = steps.find((s) => s.state === 'current');
  return (
    <div>
      <p className={styles.label}>
        {current ? interpolate(content.progress, { index: current.index, total: steps.length }) : content.finished}
      </p>
      <ol className={styles.list}>
        {steps.map((s) => (
          <li
            key={s.id}
            className={`${styles.step} ${stateClass[s.state]} ${answerClass(s)}`}
            title={interpolate(content.tooltip, { id: s.id, premise: s.premise })}
          >
            {s.index}
          </li>
        ))}
      </ol>
    </div>
  );
}
