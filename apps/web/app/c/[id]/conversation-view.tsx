'use client';

import type { ConversationDto, TurnResponseDto } from '@app/shared';
import Link from 'next/link';
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { CoherenceReport } from '../../../components/coherence-report';
import { MessageText } from '../../../components/message-text';
import { Registry } from '../../../components/registry';
import { StepPills } from '../../../components/step-pills';
import { api, ApiError } from '../../../lib/api';
import { changedPremiseIds } from '../../../lib/premises';
import { recentFrom, rememberConversation } from '../../../lib/recent';

// Réponses rapides : elles préremplissent le champ, la personne peut compléter avant d'envoyer
const QUICK_REPLIES = [
  { label: "Oui, je l'accepte", text: "Oui, je l'accepte." },
  { label: 'Non, je la rejette', text: 'Non, je la rejette, parce que ' },
  { label: 'Je ne sais pas', text: 'Je ne sais pas.' },
];

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return 'La conversation a changé entre-temps. Recharge la page.';
    if (error.status === 502) {
      return `Le modèle n'a pas répondu correctement, ton message n'a pas été enregistré. Réessaie. (${error.message})`;
    }
    return error.message;
  }
  return 'Erreur inattendue.';
}

export function ConversationView({ id }: { id: string }) {
  const [conversation, setConversation] = useState<ConversationDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [lastTurn, setLastTurn] = useState<TurnResponseDto['turn'] | null>(null);
  const [changedIds, setChangedIds] = useState<Set<string>>(new Set());
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    api
      .getConversation(id)
      .then((c) => {
        setConversation(c);
        rememberConversation(recentFrom(c));
      })
      .catch((error) => setLoadError(errorMessage(error)));
  }, [id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation?.messages.length, pendingText]);

  async function send() {
    const content = draft.trim();
    if (!content || pendingText !== null || !conversation) return;
    setPendingText(content);
    setDraft('');
    setSendError(null);
    try {
      const response = await api.postMessage(id, { content });
      setChangedIds(changedPremiseIds(conversation.premises, response.conversation.premises));
      setConversation(response.conversation);
      setLastTurn(response.turn);
      rememberConversation(recentFrom(response.conversation));
    } catch (error) {
      // Rien n'a été enregistré côté API : on rend le texte à l'utilisateur
      setDraft(content);
      setSendError(errorMessage(error));
    } finally {
      setPendingText(null);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void send();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Entrée envoie, Maj+Entrée va à la ligne ; on ignore Entrée pendant une composition (accents, IME)
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  }

  function quickReply(text: string) {
    setDraft(text);
    inputRef.current?.focus();
  }

  if (loadError) {
    return (
      <main className="page">
        <p className="error">{loadError}</p>
        <Link href="/">Retour à l&apos;accueil</Link>
      </main>
    );
  }
  if (!conversation) {
    return <main className="page muted">Chargement…</main>;
  }

  const contradictionPremise = lastTurn?.contradiction
    ? conversation.premises.find((p) => p.id === lastTurn.contradiction!.premiseId)
    : undefined;
  const busy = pendingText !== null;

  return (
    <main className="page conversation">
      <header className="conversation-header">
        <div>
          <p className="eyebrow">Sujet</p>
          <h1>{conversation.title}</h1>
        </div>
        <StepPills steps={conversation.steps} />
      </header>

      <div className="conversation-body">
        <section className="chat">
          {conversation.messages.length === 0 && !busy && (
            <article className="message message-assistant">
              <p className="message-author">Examinateur</p>
              <p>Première prémisse :</p>
              <blockquote className="quote-block">« {conversation.currentStep?.premise} »</blockquote>
              <p>Tu l&apos;acceptes, tu la rejettes (et pourquoi), ou tu suspends ton jugement ?</p>
            </article>
          )}
          {conversation.messages.map((m) => (
            <article key={m.id} className={`message message-${m.role}`}>
              <p className="message-author">{m.role === 'user' ? 'Toi' : 'Examinateur'}</p>
              <MessageText text={m.content} />
              {m.linkConnectors.length > 0 && (
                <span className="tag link-tag">
                  Lien énoncé par toi : {m.linkConnectors.map((c) => `« ${c} »`).join(', ')}
                </span>
              )}
            </article>
          ))}
          {lastTurn?.contradiction && !busy && (
            <aside className="contradiction">
              <strong>Contradiction relevée</strong>
              {contradictionPremise && <span> avec « {contradictionPremise.text} »</span>}
              <p>{lastTurn.contradiction.explanation}</p>
            </aside>
          )}
          {busy && (
            <>
              <article className="message message-user">
                <p className="message-author">Toi</p>
                <p>{pendingText}</p>
              </article>
              <p className="muted thinking">L&apos;examinateur réfléchit…</p>
            </>
          )}
          <div ref={bottomRef} />

          <form className="card composer" onSubmit={onSubmit}>
            <div className="quick-replies">
              {QUICK_REPLIES.map((q) => (
                <button key={q.label} type="button" className="secondary" disabled={busy} onClick={() => quickReply(q.text)}>
                  {q.label}
                </button>
              ))}
            </div>
            <label htmlFor="reply">Ta réponse</label>
            {sendError && <p className="error">{sendError}</p>}
            <div className="composer-row">
              <textarea
                id="reply"
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Réponds avec tes mots, et donne ta raison si tu rejettes"
                rows={2}
                maxLength={4000}
                disabled={busy}
              />
              <button type="submit" disabled={busy || draft.trim() === ''}>
                Envoyer
              </button>
            </div>
          </form>
        </section>

        <aside className="side">
          <Registry
            premises={conversation.premises}
            steps={conversation.steps}
            changedIds={changedIds}
            issues={conversation.coherenceIssues}
          />
          {conversation.report && <CoherenceReport report={conversation.report} premises={conversation.premises} />}
        </aside>
      </div>
    </main>
  );
}
