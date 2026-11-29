'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import { HOME_CONTENT } from '../../content';
import styles from './open-by-id.module.css';

const content = HOME_CONTENT.openById;

// Opens a conversation that is not in the recent list (another browser, another device).
export default function OpenById() {
  const router = useRouter();
  const [id, setId] = useState('');

  function open(event: FormEvent) {
    event.preventDefault();
    if (id.trim()) router.push(ROUTES.conversation(id.trim()));
  }

  return (
    <details className={styles.details}>
      <summary>{content.summary}</summary>
      <form onSubmit={open} className={styles.form}>
        <input
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder={content.placeholder}
          className={styles.input}
        />
        <button type="submit" disabled={!id.trim()}>
          {content.submit}
        </button>
      </form>
    </details>
  );
}
