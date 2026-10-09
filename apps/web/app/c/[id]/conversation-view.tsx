'use client';

import type { ConversationDto, TurnResponseDto } from '@app/shared';
import Link from 'next/link';
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { CoherenceReport } from '../../../components/coherence-report';
import { Registry } from '../../../components/registry';
import { api, ApiError } from '../../../lib/api';
import { changedPremiseIds } from '../../../lib/premises';
import { previewOf, rememberConversation } from '../../../lib/recent';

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

  useEffect(() => {
    api
      .getConversation(id)
      .then((c) => {
        setConversation(c);
        const firstUser = c.messages.find((m) => m.role === 'user');
        rememberConversation({
          id: c.id,
          // La prémisse de la 1re étape est créée avec la conversation
          createdAt: c.premises[0]?.createdAt ?? new Date().toISOString(),
          preview: firstUser ? previewOf(firstUser.content) : '',
        });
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
      rememberConversation({
        id,
        createdAt: response.conversation.premises[0].createdAt,
        preview: previewOf(response.conversation.messages.find((m) => m.role === 'user')!.content),
      });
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

  const step = conversation.currentStep;
  const contradictionPremise = lastTurn?.contradiction
    ? conversation.premises.find((p) => p.id === lastTurn.contradiction!.premiseId)
    : undefined;

  return (
    <main className="conversation">
      <section className="chat">
        <header className="chat-header">
          <Link href="/">← Accueil</Link>
          <p className="step-banner">
            {step ? (
              <>
                Étape {step.index}/{step.total} : « {step.premise} »
              </>
            ) : (
              'Chaîne terminée'
            )}
          </p>
        </header>

        <div className="messages">
          {conversation.messages.length === 0 && pendingText === null && (
            <p className="muted">
              Première prémisse proposée : « {step?.premise} ». Tu l&apos;acceptes, la rejettes (et
              pourquoi), ou tu suspends ton jugement ?
            </p>
          )}
          {conversation.messages.map((m) => (
            <div key={m.id} className={`message message-${m.role}`}>
              <span className="message-author">{m.role === 'user' ? 'Toi' : 'IA'}</span>
              <p>{m.content}</p>
            </div>
          ))}
          {lastTurn?.contradiction && pendingText === null && (
            <div className="contradiction">
              <strong>Contradiction relevée</strong>
              {contradictionPremise && <span> avec « {contradictionPremise.text} »</span>}
              <p>{lastTurn.contradiction.explanation}</p>
            </div>
          )}
          {pendingText !== null && (
            <>
              <div className="message message-user">
                <span className="message-author">Toi</span>
                <p>{pendingText}</p>
              </div>
              <p className="muted thinking">L&apos;IA réfléchit…</p>
            </>
          )}
          <div ref={bottomRef} />
        </div>

        <form className="composer" onSubmit={onSubmit}>
          {sendError && <p className="error">{sendError}</p>}
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Ton message… (Entrée pour envoyer, Maj+Entrée pour aller à la ligne)"
            rows={3}
            maxLength={4000}
            disabled={pendingText !== null}
          />
          <button type="submit" disabled={pendingText !== null || draft.trim() === ''}>
            Envoyer
          </button>
        </form>
      </section>

      <aside className="side">
        {conversation.report && <CoherenceReport report={conversation.report} premises={conversation.premises} />}
        <Registry
          premises={conversation.premises}
          changedIds={changedIds}
          currentStepId={step?.id ?? null}
          issues={conversation.coherenceIssues}
        />
      </aside>
    </main>
  );
}
