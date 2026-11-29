import type { CoherenceReportDto, ModuleMap } from '@app/shared';
import { ISSUE_DESCRIPTIONS } from '../coherence/coherence-rules';
import type { DependencyEdge, DetectedIssue } from '../coherence/detect-issues';
import type { LlmMessage } from '../llm/llm-provider';
import type { RegistryPremise } from './turn-rules';

// Neutralizes reserved tags in the user's text, so that they cannot forge a fake <etat>
// block or close the <message> tag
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
    // Computed by the system from the graph: the first one is the priority subject
    problemesDeCoherence: issues.map((i) => ({
      cle: i.key,
      type: i.type,
      description: ISSUE_DESCRIPTIONS[i.type],
      premisses: i.premiseIds,
    })),
    sujetPrioritaire: issues[0]?.key ?? null,
    // Premises the person presents as given (« puisque … ») and missing from the registry
    presupposees: presuppositions,
    etapeCourante: step
      ? {
          id: step.id,
          position: `${index + 1}/${map.steps.length}`,
          premisse: step.premise,
          objectionsConnues: step.objections.map((o) => ({ camp: o.side, texte: o.text })),
        }
      : null,
    // To move on within the same message if the current premise gets a final status
    etapeSuivante: next ? { id: next.id, premisse: next.premise } : null,
    chaineTerminee: step === null,
    // Coherence report computed by the system, once the chain is finished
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
