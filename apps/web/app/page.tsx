'use client';

import type { EvalReferenceDto, ModuleSummaryDto } from '@app/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { loadRecent, RecentConversation, recentFrom, rememberConversation } from '../lib/recent';

const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

// « 2026-10-09T19-13-34 » (horodatage du run) → date lisible
function runDate(stamp: string): string {
  const iso = stamp.replace(/T(\d{2})-(\d{2})-(\d{2})$/, 'T$1:$2:$3');
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? stamp : dateFormat.format(date);
}

function relativeDay(iso: string | undefined): string {
  if (!iso) return '';
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(new Date(iso))) / 86_400_000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return 'Hier';
  return dateFormat.format(new Date(iso));
}

function ReferenceLine({ reference }: { reference: EvalReferenceDto }) {
  const s = reference.bySide;
  return (
    <>
      {' '}
      Référence du {runDate(reference.date)}, prompt {reference.promptVersion} : croyant {s.theist.passed}/
      {s.theist.total}, athée {s.atheist.passed}/{s.atheist.total}
      {s.neutral.total > 0 && `, neutre ${s.neutral.passed}/${s.neutral.total}`}.
    </>
  );
}

export default function Home() {
  const router = useRouter();
  const [recent, setRecent] = useState<RecentConversation[]>([]);
  const [module, setModule] = useState<ModuleSummaryDto | null>(null);
  const [reference, setReference] = useState<EvalReferenceDto | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState('');

  useEffect(() => {
    // localStorage n'existe que dans le navigateur : lecture après le premier rendu
    setRecent(loadRecent());
    api.currentModule().then(setModule).catch(() => setModule(null));
    // Sans run complet (ou sans API), rien n'est affiché
    api.reference().then((r) => setReference(r.reference)).catch(() => setReference(null));
  }, []);

  async function create() {
    setCreating(true);
    setError(null);
    try {
      const conversation = await api.createConversation();
      rememberConversation(recentFrom(conversation));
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
      <section className="hero">
        <h1>Un examinateur qui ne prend pas parti</h1>
        <p className="lead">
          Il ne te dit pas quoi penser. Il avance prémisse par prémisse, retient ce que tu as admis, et te montre où ton
          raisonnement tient et où il se contredit.
        </p>
      </section>

      <section className="principles">
        <div>
          <h3>Une prémisse à la fois</h3>
          <p>Tu acceptes, tu rejettes avec une raison, ou tu suspends ton jugement. Chaque réponse est enregistrée.</p>
        </div>
        <div>
          <h3>Ce que tu as admis fait foi</h3>
          <p>Si une affirmation contredit une prémisse acceptée, il te demande laquelle des deux tu gardes.</p>
        </div>
        <div>
          <h3>La même exigence pour tous</h3>
          <p>
            Chaque règle est testée sur des cas construits en miroir.
            {reference && <ReferenceLine reference={reference} />}
          </p>
        </div>
      </section>

      <h2>Choisis un sujet</h2>
      <div className="subjects">
        <article className="card subject">
          <p className="eyebrow">Prochain module</p>
          <h3>Le libre arbitre existe-t-il ?</h3>
          <p>L&apos;argument classique du déterminisme : si tout a une cause, nos choix sont-ils encore libres ?</p>
          <span className="tag">Bientôt</span>
        </article>
        <article className="card subject">
          <p className="eyebrow">
            {module ? `${module.steps} étapes · ${module.objections} objections` : 'Module actif'}
          </p>
          <h3>{module?.title ?? 'Dieu existe-t-il ?'}</h3>
          <p>
            De « quelque chose existe » à la question d&apos;une cause première, avec les objections des deux camps.
          </p>
          <button onClick={create} disabled={creating}>
            {creating ? 'Création…' : 'Commencer'}
          </button>
          {error && <p className="error">{error}</p>}
        </article>
        <article className="card subject">
          <p className="eyebrow">Texte libre</p>
          <h3>Ton propre argument</h3>
          <p>Colle un raisonnement : le moteur en retrouve les prémisses, dites et cachées, et les liens entre elles.</p>
          <span className="tag">Bientôt</span>
        </article>
      </div>

      <h2>Reprendre une conversation</h2>
      {recent.length === 0 ? (
        <p className="muted">Aucune conversation dans ce navigateur.</p>
      ) : (
        <ul className="recent">
          {recent.map((c) => (
            <li key={c.id}>
              <Link href={`/c/${c.id}`}>
                <span className="recent-title">
                  {c.title ?? 'Conversation'}
                  {c.preview && <span className="muted"> — {c.preview}</span>}
                </span>
                <span className="recent-meta">
                  {relativeDay(c.updatedAt ?? c.createdAt)}
                  {c.stepTotal ? ` · étape ${c.stepIndex} sur ${c.stepTotal}` : ''}
                </span>
                {c.finished !== undefined &&
                  (c.finished ? (
                    <span className="status-pill status-accepted">✓ Chaîne terminée</span>
                  ) : (
                    <span className="status-pill status-pending">◷ En cours</span>
                  ))}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small">Conversations enregistrées sur cet appareil.</p>

      <details className="open-by-id">
        <summary>Ouvrir une conversation par son identifiant</summary>
        <form onSubmit={open}>
          <input value={openId} onChange={(e) => setOpenId(e.target.value)} placeholder="Identifiant" />
          <button type="submit" disabled={!openId.trim()}>
            Ouvrir
          </button>
        </form>
      </details>
    </main>
  );
}
