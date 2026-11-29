'use client';

import Link from 'next/link';
import { LoadState } from '@/components/load-state';
import { ROUTES } from '@/constants/routes';
import Chat from './components/chat/Chat';
import Composer from './components/composer/Composer';
import Registry from './components/registry/Registry';
import StepPills from './components/step-pills/StepPills';
import { CONVERSATION_CONTENT } from './content';
import styles from './conversation.module.css';
import { useConversation } from './useConversation';

const content = CONVERSATION_CONTENT.header;

// Conversation screen: the exchange with the examiner, and the registry of premises it builds.
export default function Conversation({ id }: { id: string }) {
  const { conversation, loadError, draft, setDraft, pendingText, sendError, lastTurn, changedIds, send } =
    useConversation(id);

  if (!conversation) return <LoadState error={loadError} />;

  const busy = pendingText !== null;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>{content.eyebrow}</p>
          <h1 className={styles.title}>{conversation.title}</h1>
        </div>
        <StepPills steps={conversation.steps} />
      </header>

      <div className={styles.body}>
        <section className={styles.chat}>
          <Chat conversation={conversation} pendingText={pendingText} contradiction={lastTurn?.contradiction ?? null} />
          <Composer draft={draft} onDraft={setDraft} busy={busy} error={sendError} onSend={send} />
        </section>

        <aside className={styles.side}>
          <Registry
            premises={conversation.premises}
            steps={conversation.steps}
            changedIds={changedIds}
            issues={conversation.coherenceIssues}
          />
          <Link href={ROUTES.report(id)} className={styles.reportLink}>
            {content.reportLink}
          </Link>
        </aside>
      </div>
    </main>
  );
}
