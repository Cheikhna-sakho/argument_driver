'use client';

import type { EvalReferenceDto } from '@app/shared';
import { interpolate } from '@/utils/content';
import { runDate } from '@/utils/date';
import OpenById from './components/open-by-id/OpenById';
import RecentList from './components/recent-list/RecentList';
import SubjectCards from './components/subject-cards/SubjectCards';
import { HOME_CONTENT as content } from './content';
import styles from './home.module.css';
import { useHome } from './useHome';

// Scores of the last complete eval run, by side: the proof behind "the same demand for all".
function referenceText(reference: EvalReferenceDto): string {
  const text = content.principles.sameForAll;
  const score = (side: keyof EvalReferenceDto['bySide']) => interpolate(text.score, reference.bySide[side]);
  return interpolate(text.reference, {
    date: runDate(reference.date),
    promptVersion: reference.promptVersion,
    theist: score('theist'),
    atheist: score('atheist'),
    neutral:
      reference.bySide.neutral.total > 0 ? interpolate(text.referenceNeutral, { neutral: score('neutral') }) : '',
  });
}

// Home screen: what the examiner does, the subjects, and the conversations to resume.
export default function Home() {
  const { recent, activeModule, reference, creating, error, create } = useHome();
  const { onePremise, admitted, sameForAll } = content.principles;

  return (
    <main className={styles.page}>
      <section>
        <h1 className={styles.heroTitle}>{content.hero.title}</h1>
        <p className={styles.lead}>{content.hero.lead}</p>
      </section>

      <section className={styles.principles}>
        <div>
          <h3 className={styles.principleTitle}>{onePremise.title}</h3>
          <p className={styles.principleText}>{onePremise.text}</p>
        </div>
        <div>
          <h3 className={styles.principleTitle}>{admitted.title}</h3>
          <p className={styles.principleText}>{admitted.text}</p>
        </div>
        <div>
          <h3 className={styles.principleTitle}>{sameForAll.title}</h3>
          <p className={styles.principleText}>
            {sameForAll.text}
            {reference && ` ${referenceText(reference)}`}
          </p>
        </div>
      </section>

      <SubjectCards activeModule={activeModule} creating={creating} error={error} onStart={create} />
      <RecentList conversations={recent} />
      <OpenById />
    </main>
  );
}
