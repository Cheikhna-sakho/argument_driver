import type { CoherenceReportDto, ModuleMap } from '@app/shared';
import { ISSUE_DESCRIPTIONS } from '../coherence/coherence-rules';
import type { DependencyEdge, DetectedIssue } from '../coherence/detect-issues';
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
  edges: DependencyEdge[] = [],
  issues: DetectedIssue[] = [],
  report: CoherenceReportDto | null = null,
  presuppositions: string[] = [],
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
      dependDe: edges
        .filter((e) => e.premiseId === p.id)
        .map((e) => ({ base: e.baseId, statut: e.status })),
      deduction: p.inference ?? 'unchallenged',
    })),
    // Calculés par le système à partir du graphe : le premier est le sujet prioritaire
    problemesDeCoherence: issues.map((i) => ({
      cle: i.key,
      type: i.type,
      description: ISSUE_DESCRIPTIONS[i.type],
      premisses: i.premiseIds,
    })),
    sujetPrioritaire: issues[0]?.key ?? null,
    // Prémisses que la personne présente comme acquises (« puisque … ») et absentes du registre
    presupposees: presuppositions,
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
    // Bilan de cohérence calculé par le système, une fois la chaîne terminée
    bilan: report,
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
