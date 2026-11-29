import type { z } from 'zod';

export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LlmRequest<T> {
  system: string;
  messages: LlmMessage[];
  // Expected JSON shape: constrains the output on the API side, validation stays with the caller
  schema: z.ZodType<T>;
  schemaName: string;
}

export interface LlmResponse {
  // Raw JSON returned by the model, NOT validated
  rawText: string;
  model: string;
  // inputTokens: uncached input (Anthropic convention); tokens read from or written to the cache
  // are counted separately, for an accurate cost
  usage: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };
}

export interface LlmProvider {
  readonly name: LlmProviderName;
  complete<T>(req: LlmRequest<T>): Promise<LlmResponse>;
}

export const LLM_PROVIDER_NAMES = ['anthropic', 'azure-openai'] as const;
export type LlmProviderName = (typeof LLM_PROVIDER_NAMES)[number];

// Nest injection token (an interface does not exist at runtime)
export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

// The model answered, but not in a usable way (refusal, truncated or empty response)
export class LlmResponseError extends Error {
  constructor(
    readonly provider: LlmProviderName,
    readonly reason: 'refusal' | 'truncated' | 'empty',
    detail: string,
  ) {
    super(`[${provider}] ${reason}: ${detail}`);
  }
}
