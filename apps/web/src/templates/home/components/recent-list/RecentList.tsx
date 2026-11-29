import Link from 'next/link';
import { Pill } from '@/components/pill';
import { ROUTES } from '@/constants/routes';
import { interpolate } from '@/utils/content';
import { relativeDay } from '@/utils/date';
import type { RecentConversation } from '@/utils/recentConversations';
import { HOME_CONTENT } from '../../content';
import styles from './recent-list.module.css';

const content = HOME_CONTENT.recent;

// Conversations opened in this browser, most recent first.
export default function RecentList({ conversations }: { conversations: RecentConversation[] }) {
  return (
    <>
      <h2>{content.title}</h2>
      {conversations.length === 0 ? (
        <p className={styles.empty}>{content.empty}</p>
      ) : (
        <ul className={styles.list}>
          {conversations.map((c) => (
            <li key={c.id}>
              <Link href={ROUTES.conversation(c.id)} className={styles.link}>
                <span className={styles.title}>
                  {c.title ?? content.untitled}
                  {c.preview && (
                    <span className={styles.preview}>{interpolate(content.preview, { preview: c.preview })}</span>
                  )}
                </span>
                <span className={styles.meta}>
                  {relativeDay(c.updatedAt ?? c.createdAt)}
                  {c.stepIndex && c.stepTotal
                    ? interpolate(content.step, { index: c.stepIndex, total: c.stepTotal })
                    : ''}
                </span>
                {/* Entries saved before the progress was recorded have no state to show */}
                {c.finished !== undefined &&
                  (c.finished ? (
                    <Pill tone="accepted" icon="✓">
                      {content.finished}
                    </Pill>
                  ) : (
                    <Pill tone="pending" icon="◷">
                      {content.ongoing}
                    </Pill>
                  ))}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.note}>{content.note}</p>
    </>
  );
}
