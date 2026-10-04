import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { LlmProvider, LlmRequest, LlmResponse, LlmResponseError } from './llm-provider';

export interface AnthropicProviderOptions {
  apiKey: string;
  model: string;
  effort: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
}

export class AnthropicProvider implements LlmProvider {
  readonly name = 'anthropic' as const;
  private readonly client: Anthropic;

  constructor(private readonly options: AnthropicProviderOptions) {
    this.client = new Anthropic({ apiKey: options.apiKey });
  }

  async complete<T>(req: LlmRequest<T>): Promise<LlmResponse> {
    // create() et non parse() : on veut le texte brut, la validation Zod se fait chez l'appelant
    const response = await this.client.messages.create({
      model: this.options.model,
      max_tokens: 16000,
      system: req.system,
      messages: req.messages,
      output_config: {
        effort: this.options.effort,
        format: zodOutputFormat(req.schema),
      },
    });

    // Un refus arrive en HTTP 200 : il faut le détecter nous-mêmes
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
      },
    };
  }
}
