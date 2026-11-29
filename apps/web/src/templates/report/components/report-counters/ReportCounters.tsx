import type { CoherenceReportDto } from '@app/shared';
import { interpolate, pluralize } from '@/utils/content';
import { REPORT_CONTENT } from '../../content';
import styles from './report-counters.module.css';

const content = REPORT_CONTENT.counters;

// The four figures of the report: accepted, rejected, suspended, open incoherences.
export default function ReportCounters({ report }: { report: CoherenceReportDto }) {
  const unjustified = report.rejectedUnjustified.length;
  const rejected = report.rejectedJustified.length + unjustified;
  const counters = [
    { count: report.accepted.length, label: pluralize(report.accepted.length, content.accepted) },
    {
      count: rejected,
      label:
        pluralize(rejected, content.rejected) +
        (unjustified > 0 ? interpolate(content.rejectedUnjustified, { count: unjustified }) : ''),
    },
    { count: report.suspended.length, label: pluralize(report.suspended.length, content.suspended) },
    { count: report.openIssues.length, label: pluralize(report.openIssues.length, content.openIssues) },
  ];

  return (
    <section className={styles.counters}>
      {counters.map((counter) => (
        <div key={counter.label}>
          <strong className={styles.value}>{counter.count}</strong>
          <span className={styles.label}>{counter.label}</span>
        </div>
      ))}
    </section>
  );
}
