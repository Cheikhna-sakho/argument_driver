import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { LlmProvider, LlmRequest, LlmResponse, LlmResponseError } from './llm-provider';

export interface AnthropicProviderOptions {
  apiKey: string;
  model: string;
  effort: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
}

// Anthropic request, with two explicit cache breakpoints:
// 1. the system prompt (identical for every call);
// 2. the last history message, right before the turn message, which carries the volatile
//    <etat> block. No automatic caching on the last block: in the history, that message
//    is replayed without <etat>, so the written entry would never be reused.
export function buildAnthropicRequest<T>(req: LlmRequest<T>, options: Omit<AnthropicProviderOptions, 'apiKey'>) {
  const lastHistory = req.messages.length - 2;
  const messages: Anthropic.MessageParam[] = req.messages.map((m, i) =>
    i === lastHistory
      ? { role: m.role, content: [{ type: 'text', text: m.content, cache_control: { type: 'ephemeral' } }] }
      : { role: m.role, content: m.content },
  );
  return {
    model: options.model,
    max_tokens: 16000,
    system: [{ type: 'text' as const, text: req.system, cache_control: { type: 'ephemeral' as const } }],
    messages,
    output_config: {
      effort: options.effort,
      format: zodOutputFormat(req.schema),
    },
  };
}

export class AnthropicProvider implements LlmProvider {
  readonly name = 'anthropic' as const;
  private readonly client: Anthropic;

  constructor(
    private readonly options: AnthropicProviderOptions,
    // Injectable for tests
    client?: Anthropic,
  ) {
    this.client = client ?? new Anthropic({ apiKey: options.apiKey });
  }

  async complete<T>(req: LlmRequest<T>): Promise<LlmResponse> {
    // create() rather than parse(): we want the raw text, Zod validation happens in the caller
    const response = await this.client.messages.create(buildAnthropicRequest(req, this.options));

    // A refusal comes back as HTTP 200: we have to detect it ourselves
    if (response.stop_reason === 'refusal') {
      const category = response.stop_details?.category ?? 'unknown';
      throw new LlmResponseError(this.name, 'refusal', `category=${category}`);
    }
    if (response.stop_reason === 'max_tokens') {
      throw new LlmResponseError(this.name, 'truncated', 'max_tokens reached');
    }

    const rawText = response.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('');
    if (!rawText) {
      throw new LlmResponseError(this.name, 'empty', 'no text block in response');
    }

    return {
      rawText,
      model: response.model,
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
      },
    };
  }
}
