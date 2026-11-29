'use client';

import { MESSAGE_MAX_LENGTH } from '@app/shared';
import { type FormEvent, type KeyboardEvent, useRef } from 'react';
import { CONVERSATION_CONTENT } from '../../content';
import styles from './composer.module.css';

const content = CONVERSATION_CONTENT.composer;

type Props = {
  draft: string;
  onDraft: (text: string) => void;
  // A message is being sent: nothing can be typed or sent meanwhile
  busy: boolean;
  error: string | null;
  onSend: () => void;
};

// Where the person writes a reply: quick replies, the text field and the send button.
export default function Composer({ draft, onDraft, busy, error, onSend }: Props) {
  const inputRef = useRef<HTMLTextAreaElement>(null);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    onSend();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter breaks the line; Enter is ignored during a composition (accents, IME)
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onSend();
    }
  }

  function quickReply(text: string) {
    onDraft(text);
    inputRef.current?.focus();
  }

  return (
    <form className={styles.composer} onSubmit={onSubmit}>
      <div className={styles.quickReplies}>
        {content.quickReplies.map((reply) => (
          <button
            key={reply.label}
            type="button"
            className={styles.quickReply}
            disabled={busy}
            onClick={() => quickReply(reply.text)}
          >
            {reply.label}
          </button>
        ))}
      </div>
      <label htmlFor="reply" className={styles.label}>
        {content.label}
      </label>
      {error && <p className={styles.error}>{error}</p>}
      <div className={styles.row}>
        <textarea
          id="reply"
          ref={inputRef}
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={content.placeholder}
          rows={2}
          maxLength={MESSAGE_MAX_LENGTH}
          disabled={busy}
          className={styles.input}
        />
        <button type="submit" disabled={busy || draft.trim() === ''}>
          {content.submit}
        </button>
      </div>
    </form>
  );
}
