'use client';

import type { ConversationDto, PremiseDto } from '@app/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { StatusPill } from '../../../../components/status-pill';
import { api, ApiError } from '../../../../lib/api';
import { joinLabels, premiseLabels } from '../../../../lib/premises';

// Détail affiché à côté de chaque prémisse : son rôle, calculé à partir du registre
function detail(p: PremiseDto, label: (id: string) => string): string {
  const bases = p.dependsOn.filter((d) => d.status === 'confirmed').map((d) => label(d.baseId));
  if (p.stepId) return bases.length > 0 ? `Déduite de ${joinLabels(bases)}` : 'Point de départ';
  if (p.parentId) return `Ta raison contre ${label(p.parentId)}`;
  if (p.kind === 'implicit') return p.status === 'accepted' ? 'Implicite, confirmée par toi' : 'Implicite';
  if (p.kind === 'factual') return 'Affirmation de fait';
  if (p.author === 'ai') return "Avancée par l'examinateur";
  return bases.length > 0 ? `Dite par toi, déduite de ${joinLabels(bases)}` : 'Dite par toi';
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

export function BilanView({ id }: { id: string }) {
  const [conversation, setConversation] = useState<ConversationDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getConversation(id)
      .then(setConversation)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Erreur inattendue.'));
  }, [id]);

  if (error) {
    return (
      <main className="page">
        <p className="error">{error}</p>
        <Link href="/">Retour à l&apos;accueil</Link>
      </main>
    );
  }
  if (!conversation) return <main className="page muted">Chargement…</main>;

  const { report, premises } = conversation;
  const labels = premiseLabels(premises);
  const label = (pid: string) => labels.get(pid) ?? '?';
  const incoherences = report.openIssues.length + report.acknowledgedIssues.length;
  const rejected = report.rejectedJustified.length + report.rejectedUnjustified.length;
  const current = conversation.steps.find((s) => s.state === 'current');

  return (
    <main className="page bilan">
      <p className="breadcrumb">
        Bilan de cohérence · {conversation.title}
        {report.provisional && ' · provisoire'}
      </p>
      <h1>
        {report.coherent
          ? 'Tes positions tiennent ensemble'
          : `Ton raisonnement contient ${plural(incoherences, 'incohérence', 'incohérences')}`}
      </h1>
      <p className="lead">
        {report.coherent
          ? "Aucune incohérence ne reste ouverte entre tes réponses. Cohérent ne veut pas dire vrai : un ensemble cohérent peut reposer sur un point de départ faux. Ce bilan dit seulement si ce que tu soutiens peut être soutenu en même temps."
          : "Certaines de tes positions ne peuvent pas être soutenues en même temps. Ce bilan dit seulement ce qui tient ensemble, pas ce qui est vrai."}
      </p>
      {report.provisional && (
        <p className="provisional">
          Bilan provisoire : la chaîne n&apos;est pas terminée
          {current ? ` (étape ${current.index} sur ${conversation.steps.length})` : ''}.
        </p>
      )}

      <section className="card counters">
        <div>
          <strong>{report.accepted.length}</strong>
          <span>{report.accepted.length > 1 ? 'prémisses acceptées' : 'prémisse acceptée'}</span>
        </div>
        <div>
          <strong>{rejected}</strong>
          <span>
            {rejected > 1 ? 'rejetées' : 'rejetée'}
            {report.rejectedUnjustified.length > 0 ? `, dont ${report.rejectedUnjustified.length} sans raison` : ''}
          </span>
        </div>
        <div>
          <strong>{report.suspended.length}</strong>
          <span>{report.suspended.length > 1 ? 'suspendues' : 'suspendue'}</span>
        </div>
        <div>
          <strong>{report.openIssues.length}</strong>
          <span>{report.openIssues.length > 1 ? 'incohérences ouvertes' : 'incohérence ouverte'}</span>
        </div>
      </section>

      <div className="bilan-columns">
        <section className="card bilan-section">
          <h2>Ce que tu soutiens</h2>
          <ul className="held">
            {premises.map((p) => (
              <li key={p.id}>
                <span className="premise-label">{label(p.id)}</span>
                <span className="held-text">{p.text}</span>
                <span className="held-detail">{detail(p, label)}</span>
                <StatusPill status={p.status} />
              </li>
            ))}
          </ul>
        </section>

        <section className="card bilan-section">
          <h2>Ce qui en découle</h2>
          {report.consequences.sentences.length === 0 ? (
            <p className="muted">Aucune déduction n&apos;a encore été examinée.</p>
          ) : (
            report.consequences.sentences.map((s, i) => <p key={i}>{s}</p>)
          )}
          {report.consequences.note && <p className="note-box">{report.consequences.note}</p>}
        </section>
      </div>

      <section className="card bilan-section">
        <h2>Ce qui a été soulevé en chemin</h2>
        {report.raised.length === 0 ? (
          <p className="muted">Rien n&apos;a été soulevé pour l&apos;instant.</p>
        ) : (
          <ul className="raised">
            {report.raised.map((item, i) => (
              <li key={i}>
                <div className="raised-head">
                  <strong>{item.title}</strong>
                  <span className={`badge-tone tone-${item.tone}`}>{item.badge}</span>
                </div>
                <p>{item.text}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="actions">
        <Link href={`/c/${id}`} className="button">
          Reprendre la conversation
        </Link>
        <Link href="/" className="button secondary">
          Essayer un autre sujet
        </Link>
      </div>
    </main>
  );
}
