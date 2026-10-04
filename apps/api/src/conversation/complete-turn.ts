import type { LlmProvider, LlmResponse } from '../llm/llm-provider';
import type { LlmMessage } from '../llm/llm-provider';
import { TurnOutput, TurnOutputSchema } from './turn-output.schema';

export const MAX_ATTEMPTS = 2;

export class TurnOutputInvalidError extends Error {
  constructor(readonly issues: string[]) {
    super(`Sortie du modèle invalide après ${MAX_ATTEMPTS} tentatives : ${issues.join(' ; ')}`);
  }
}

export interface CompletedTurn {
  output: TurnOutput;
  attempts: number;
  llm: LlmResponse;
}

function parseOutput(rawText: string): { output?: TurnOutput; issues: string[] } {
  let json: unknown;
  try {
    json = JSON.parse(rawText);
  } catch (error) {
    return { issues: [`JSON invalide : ${(error as Error).message}`] };
  }
  const result = TurnOutputSchema.safeParse(json);
  if (!result.success) {
    return { issues: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  }
  return { output: result.data, issues: [] };
}

// Appelle le modèle et valide sa sortie ; une seule nouvelle tentative si elle est invalide.
// Les erreurs du provider (refus, troncature, réseau) ne sont pas retentées ici.
export async function completeTurn(
  provider: LlmProvider,
  system: string,
  messages: LlmMessage[],
): Promise<CompletedTurn> {
  let issues: string[] = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const llm = await provider.complete({
      system,
      messages,
      schema: TurnOutputSchema,
      schemaName: 'turn_output',
    });
    const parsed = parseOutput(llm.rawText);
    if (parsed.output) {
      return { output: parsed.output, attempts: attempt, llm };
    }
    issues = parsed.issues;
  }
  throw new TurnOutputInvalidError(issues);
}
