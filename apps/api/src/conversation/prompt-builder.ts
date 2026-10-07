import type { ModuleMap } from '@app/shared';
import type { LlmMessage } from '../llm/llm-provider';
import type { RegistryPremise } from './turn-rules';

// Neutralise les balises réservées dans le texte de l'utilisateur, pour qu'il ne puisse pas
// fabriquer un faux bloc <etat> ou fermer la balise <message>
export function sanitizeUserText(text: string): string {
  return text.replace(/<(\s*\/?\s*(?:etat|message)\b)/gi, '&lt;$1');
}

export function buildStateBlock(
  map: ModuleMap,
  currentStepId: string | null,
  registry: RegistryPremise[],
): string {
  const index = map.steps.findIndex((s) => s.id === currentStepId);
  const step = index >= 0 ? map.steps[index] : null;
  const next = index >= 0 ? (map.steps[index + 1] ?? null) : null;
  const state = {
    registre: registry.map((p) => ({
      id: p.id,
      texte: p.text,
      auteur: p.author,
      nature: p.kind ?? 'carte',
      statut: p.status,
      raison: p.reason,
      parentId: p.parentId,
      etapeDeLaCarte: p.stepId,
    })),
    etapeCourante: step
      ? {
          id: step.id,
          position: `${index + 1}/${map.steps.length}`,
          premisse: step.premise,
          objectionsConnues: step.objections.map((o) => ({ camp: o.side, texte: o.text })),
        }
      : null,
    // Pour enchaîner dans le même message si la prémisse en cours reçoit un statut final
    etapeSuivante: next ? { id: next.id, premisse: next.premise } : null,
    chaineTerminee: step === null,
  };
  return JSON.stringify(state, null, 2);
}

export function buildTurnMessages(params: {
  history: LlmMessage[];
  stateBlock: string;
  userText: string;
}): LlmMessage[] {
  const history = params.history.map((m) =>
    m.role === 'user' ? { ...m, content: sanitizeUserText(m.content) } : m,
  );
  const last = [
    `<etat>\n${params.stateBlock}\n</etat>`,
    `<message>\n${sanitizeUserText(params.userText)}\n</message>`,
  ].join('\n\n');
  return [...history, { role: 'user', content: last }];
}
