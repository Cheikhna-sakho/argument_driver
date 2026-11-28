import type { PremiseStatus } from '@app/shared';
import { STATUS_LABELS } from '../lib/premises';

const ICONS: Record<PremiseStatus, string> = {
  pending: '◷',
  accepted: '✓',
  rejected_justified: '✕',
  rejected_unjustified: '✕',
  suspended: '⏸',
};

export function StatusPill({ status }: { status: PremiseStatus }) {
  return (
    <span className={`status-pill status-${status}`}>
      <span aria-hidden>{ICONS[status]}</span> {STATUS_LABELS[status]}
    </span>
  );
}
