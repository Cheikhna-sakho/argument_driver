import type { PremiseStatus } from '@app/shared';
import { SHARED_CONTENT } from '@/constants/content';
import Pill, { type PillTone } from './Pill';

const content = SHARED_CONTENT.premiseStatus;

const LOOK: Record<PremiseStatus, { tone: PillTone; icon: string }> = {
  pending: { tone: 'pending', icon: '◷' },
  accepted: { tone: 'accepted', icon: '✓' },
  rejected_justified: { tone: 'rejected', icon: '✕' },
  rejected_unjustified: { tone: 'rejected', icon: '✕' },
  suspended: { tone: 'suspended', icon: '⏸' },
};

// Status of a premise in the registry.
export default function StatusPill({ status }: { status: PremiseStatus }) {
  return (
    <Pill tone={LOOK[status].tone} icon={LOOK[status].icon}>
      {content[status]}
    </Pill>
  );
}
