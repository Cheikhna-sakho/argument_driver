'use client';

import type { ConversationDto, TurnResponseDto } from '@app/shared';
import { type ReactNode, useEffect, useRef } from 'react';
import { interpolate } from '@/utils/content';
import { CONVERSATION_CONTENT } from '../../content';
import MessageText from '../message-text/MessageText';
import styles from './chat.module.css';

const content = CONVERSATION_CONTENT.chat;

type Props = {
  conversation: ConversationDto;
  // Message being sent, not yet saved by the API
  pendingText: string | null;
  // Contradiction raised by the last turn, if any
  contradiction: TurnResponseDto['turn']['contradiction'];
};

function Message({ role, children }: { role: 'user' | 'assistant'; children: ReactNode }) {
  return (
    <article className={role === 'user' ? styles.userMessage : styles.message}>
      <p className={styles.author}>{role === 'user' ? content.you : content.examiner}</p>
      {children}
    </article>
  );
}

// The exchange: every message, then what the last turn raised or what is being sent.
export default function Chat({ conversation, pendingText, contradiction }: Props) {
  const { messages, currentStep, premises } = conversation;
  const busy = pendingText !== null;
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pendingText]);

  const contradicted = contradiction ? premises.find((p) => p.id === contradiction.premiseId) : undefined;

  return (
    <>
      {messages.length === 0 && !busy && currentStep && (
        <Message role="assistant">
          <MessageText text={interpolate(content.opening, { premise: currentStep.premise })} />
        </Message>
      )}
      {messages.map((m) => (
        <Message key={m.id} role={m.role}>
          <MessageText text={m.content} />
          {m.linkConnectors.length > 0 && (
            <span className={styles.linkTag}>
              {interpolate(content.statedLink, {
                connectors: m.linkConnectors.map((connector) => interpolate(content.connector, { connector })).join(', '),
              })}
            </span>
          )}
        </Message>
      ))}
      {contradiction && !busy && (
        <aside className={styles.contradiction}>
          <strong>{content.contradiction.title}</strong>
          {contradicted && <span>{interpolate(content.contradiction.withPremise, { text: contradicted.text })}</span>}
          <p className={styles.contradictionText}>{contradiction.explanation}</p>
        </aside>
      )}
      {busy && (
        <>
          <Message role="user">
            <p>{pendingText}</p>
          </Message>
          <p className={styles.thinking}>{content.thinking}</p>
        </>
      )}
      <div ref={bottomRef} />
    </>
  );
}
