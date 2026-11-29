import type { ModuleSummaryDto } from '@app/shared';
import { interpolate } from '@/utils/content';
import { HOME_CONTENT } from '../../content';
import styles from './subject-cards.module.css';

const content = HOME_CONTENT.subjects;

type Props = {
  activeModule: ModuleSummaryDto | null;
  creating: boolean;
  error: string | null;
  onStart: () => void;
};

// The subjects: the active module, which starts a conversation, between the two to come.
export default function SubjectCards({ activeModule, creating, error, onStart }: Props) {
  return (
    <>
      <h2>{content.title}</h2>
      <div className={styles.list}>
        <article className={styles.card}>
          <p className={styles.eyebrow}>{content.next.eyebrow}</p>
          <h3 className={styles.title}>{content.next.title}</h3>
          <p className={styles.text}>{content.next.text}</p>
          <span className={styles.soon}>{content.soon}</span>
        </article>
        <article className={styles.card}>
          <p className={styles.eyebrow}>
            {activeModule
              ? interpolate(content.active.eyebrow, {
                  steps: activeModule.steps,
                  objections: activeModule.objections,
                })
              : content.active.eyebrowFallback}
          </p>
          <h3 className={styles.title}>{activeModule?.title ?? content.active.titleFallback}</h3>
          <p className={styles.text}>{content.active.text}</p>
          <button onClick={onStart} disabled={creating}>
            {creating ? content.active.starting : content.active.start}
          </button>
          {error && <p className={styles.error}>{error}</p>}
        </article>
        <article className={styles.card}>
          <p className={styles.eyebrow}>{content.freeText.eyebrow}</p>
          <h3 className={styles.title}>{content.freeText.title}</h3>
          <p className={styles.text}>{content.freeText.text}</p>
          <span className={styles.soon}>{content.soon}</span>
        </article>
      </div>
    </>
  );
}
