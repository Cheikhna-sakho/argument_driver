import type { z } from 'zod';

export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LlmRequest<T> {
  system: string;
  messages: LlmMessage[];
  // Forme JSON attendue : contraint la sortie côté API, la validation reste à l'appelant
  schema: z.ZodType<T>;
  schemaName: string;
}

export interface LlmResponse {
  // JSON brut renvoyé par le modèle, NON validé
  rawText: string;
  model: string;
  // inputTokens : entrée hors cache (convention Anthropic) ; les tokens lus ou écrits en cache
  // sont comptés à part, pour un coût juste
  usage: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };
}

export interface LlmProvider {
  readonly name: LlmProviderName;
  complete<T>(req: LlmRequest<T>): Promise<LlmResponse>;
}

export const LLM_PROVIDER_NAMES = ['anthropic', 'azure-openai'] as const;
export type LlmProviderName = (typeof LLM_PROVIDER_NAMES)[number];

// Token d'injection Nest (une interface n'existe pas à l'exécution)
export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

// Le modèle a répondu, mais pas de façon exploitable (refus, réponse tronquée, vide)
export class LlmResponseError extends Error {
  constructor(
    readonly provider: LlmProviderName,
    readonly reason: 'refusal' | 'truncated' | 'empty',
    detail: string,
  ) {
    super(`[${provider}] ${reason}: ${detail}`);
  }
}
