'use client';

import Link from 'next/link';
import { LoadState } from '@/components/load-state';
import { ROUTES } from '@/constants/routes';
import { interpolate, pluralize } from '@/utils/content';
import HeldPremises from './components/held-premises/HeldPremises';
import RaisedList from './components/raised-list/RaisedList';
import ReportCounters from './components/report-counters/ReportCounters';
import { REPORT_CONTENT as content } from './content';
import styles from './report.module.css';
import { useReport } from './useReport';

// Coherence report of a conversation: whether the person's positions hold together, what they
// hold, what follows from it and what was raised along the way. Coherent does not mean true.
export default function Report({ id }: { id: string }) {
  const { conversation, error } = useReport(id);

  if (!conversation) return <LoadState error={error} />;

  const { report, premises, steps } = conversation;
  const verdict = report.coherent ? content.coherent : content.incoherent;
  // An incoherence the person knowingly keeps is still one
  const incoherences = report.openIssues.length + report.acknowledgedIssues.length;
  const currentStep = steps.find((s) => s.state === 'current');

  return (
    <main className={styles.page}>
      <p className={styles.breadcrumb}>
        {interpolate(content.breadcrumb, { title: conversation.title })}
        {report.provisional && content.breadcrumbProvisional}
      </p>
      <h1 className={styles.title}>
        {report.coherent
          ? content.coherent.title
          : interpolate(pluralize(incoherences, content.incoherent.title), { count: incoherences })}
      </h1>
      <p className={styles.lead}>{verdict.lead}</p>
      {report.provisional && (
        <p className={styles.provisional}>
          {interpolate(content.provisional, {
            step: currentStep
              ? interpolate(content.provisionalStep, { index: currentStep.index, total: steps.length })
              : '',
          })}
        </p>
      )}

      <ReportCounters report={report} />

      <div className={styles.columns}>
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{content.held.title}</h2>
          <HeldPremises premises={premises} />
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{content.consequences.title}</h2>
          {report.consequences.sentences.length === 0 ? (
            <p className={styles.empty}>{content.consequences.empty}</p>
          ) : (
            report.consequences.sentences.map((sentence, i) => <p key={i}>{sentence}</p>)
          )}
          {report.consequences.note && <p className={styles.note}>{report.consequences.note}</p>}
        </section>
      </div>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{content.raised.title}</h2>
        {report.raised.length === 0 ? (
          <p className={styles.empty}>{content.raised.empty}</p>
        ) : (
          <RaisedList items={report.raised} />
        )}
      </section>

      <div className={styles.actions}>
        <Link href={ROUTES.conversation(id)} className={styles.primaryAction}>
          {content.actions.resume}
        </Link>
        <Link href={ROUTES.home} className={styles.secondaryAction}>
          {content.actions.otherSubject}
        </Link>
      </div>
    </main>
  );
}
