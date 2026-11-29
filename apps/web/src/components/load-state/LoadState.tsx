import Link from 'next/link';
import { SHARED_CONTENT } from '@/constants/content';
import { ROUTES } from '@/constants/routes';
import styles from './load-state.module.css';

const content = SHARED_CONTENT.loadState;

// What a screen shows while its data is loading, or when loading failed.
export default function LoadState({ error }: { error: string | null }) {
  if (!error) return <main className={styles.loading}>{content.loading}</main>;
  return (
    <main className={styles.page}>
      <p className={styles.error}>{error}</p>
      <Link href={ROUTES.home}>{content.backHome}</Link>
    </main>
  );
}
