import type { ReactNode } from 'react';
import styles from './pill.module.css';

export type PillTone = 'accepted' | 'rejected' | 'pending' | 'suspended' | 'neutral';

type Props = {
  tone: PillTone;
  icon: string;
  children: ReactNode;
};

// Small rounded label with an icon: a status, a progress state.
export default function Pill({ tone, icon, children }: Props) {
  return (
    <span className={`${styles.pill} ${styles[tone]}`}>
      <span aria-hidden>{icon}</span> {children}
    </span>
  );
}
