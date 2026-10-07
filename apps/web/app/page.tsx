'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { loadRecent, RecentConversation, rememberConversation } from '../lib/recent';

export default function Home() {
  const router = useRouter();
  const [recent, setRecent] = useState<RecentConversation[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState('');

  // localStorage n'existe que dans le navigateur : lecture après le premier rendu
  useEffect(() => setRecent(loadRecent()), []);

  async function create() {
    setCreating(true);
    setError(null);
    try {
      const conversation = await api.createConversation();
      rememberConversation({ id: conversation.id, createdAt: new Date().toISOString(), preview: '' });
      router.push(`/c/${conversation.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Erreur inattendue.');
      setCreating(false);
    }
  }

  function open(event: FormEvent) {
    event.preventDefault();
    if (openId.trim()) router.push(`/c/${openId.trim()}`);
  }

  return (
    <main className="page home">
      <h1>Moteur d&apos;arguments</h1>
      <p className="muted">Module : « Dieu existe-t-il ? »</p>

      <button onClick={create} disabled={creating}>
        {creating ? 'Création…' : 'Nouvelle conversation'}
      </button>
      {error && <p className="error">{error}</p>}

      <h2>Conversations récentes</h2>
      {recent.length === 0 ? (
        <p className="muted">Aucune conversation dans ce navigateur.</p>
      ) : (
        <ul className="recent">
          {recent.map((c) => (
            <li key={c.id}>
              <Link href={`/c/${c.id}`}>
                <span className="recent-date">{new Date(c.createdAt).toLocaleString('fr-FR')}</span>
                <span>{c.preview || <em className="muted">pas encore de message</em>}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <form className="open-form" onSubmit={open}>
        <input
          value={openId}
          onChange={(e) => setOpenId(e.target.value)}
          placeholder="Ouvrir une conversation par son id"
        />
        <button type="submit" disabled={!openId.trim()}>
          Ouvrir
        </button>
      </form>
    </main>
  );
}
