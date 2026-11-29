import { joinLabels, type PremiseDto, premiseLabels } from '@app/shared';
import { StatusPill } from '@/components/pill';
import { interpolate } from '@/utils/content';
import { REPORT_CONTENT } from '../../content';
import styles from './held-premises.module.css';

const content = REPORT_CONTENT.held;

// Detail shown next to each premise: its role, computed from the registry.
function detail(p: PremiseDto, label: (id: string) => string): string {
  const text = content.detail;
  const bases = p.dependsOn.filter((d) => d.status === 'confirmed').map((d) => label(d.baseId));
  if (p.stepId) {
    return bases.length > 0 ? interpolate(text.deducedFrom, { labels: joinLabels(bases) }) : text.startingPoint;
  }
  if (p.parentId) return interpolate(text.reasonAgainst, { label: label(p.parentId) });
  if (p.kind === 'implicit') return p.status === 'accepted' ? text.implicitConfirmed : text.implicit;
  if (p.kind === 'factual') return text.factual;
  if (p.author === 'ai') return text.byExaminer;
  return bases.length > 0 ? interpolate(text.statedDeducedFrom, { labels: joinLabels(bases) }) : text.stated;
}

// Every premise of the registry with its role and the status the person gave it.
export default function HeldPremises({ premises }: { premises: PremiseDto[] }) {
  const labels = premiseLabels(premises);
  const label = (id: string) => labels.get(id) ?? content.unknownLabel;

  return (
    <ul className={styles.list}>
      {premises.map((p) => (
        <li key={p.id} className={styles.item}>
          <span className={styles.label}>{label(p.id)}</span>
          <span>{p.text}</span>
          <span className={styles.detail}>{detail(p, label)}</span>
          <StatusPill status={p.status} />
        </li>
      ))}
    </ul>
  );
}
