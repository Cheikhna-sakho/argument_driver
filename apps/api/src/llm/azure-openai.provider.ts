import { AzureOpenAI } from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import { LlmProvider, LlmRequest, LlmResponse, LlmResponseError } from './llm-provider';

export interface AzureOpenAiProviderOptions {
  endpoint: string;
  apiKey: string;
  deployment: string;
  apiVersion: string;
}

export class AzureOpenAiProvider implements LlmProvider {
  readonly name = 'azure-openai' as const;
  private readonly client: AzureOpenAI;

  constructor(private readonly options: AzureOpenAiProviderOptions) {
    this.client = new AzureOpenAI({
      endpoint: options.endpoint,
      apiKey: options.apiKey,
      deployment: options.deployment,
      apiVersion: options.apiVersion,
    });
  }

  async complete<T>(req: LlmRequest<T>): Promise<LlmResponse> {
    const completion = await this.client.chat.completions.create({
      // Sur Azure, "model" désigne le nom du déploiement
      model: this.options.deployment,
      messages: [{ role: 'system', content: req.system }, ...req.messages],
      response_format: zodResponseFormat(req.schema, req.schemaName),
    });

    const choice = completion.choices[0];
    if (choice?.message.refusal) {
      throw new LlmResponseError(this.name, 'refusal', choice.message.refusal);
    }
    if (choice?.finish_reason === 'length') {
      throw new LlmResponseError(this.name, 'truncated', 'max tokens reached');
    }
    const rawText = choice?.message.content;
    if (!rawText) {
      throw new LlmResponseError(this.name, 'empty', 'no content in response');
    }

    return {
      rawText,
      model: completion.model,
      usage: {
        // Azure OpenAI met en cache automatiquement ; prompt_tokens inclut les tokens en cache
        inputTokens:
          (completion.usage?.prompt_tokens ?? 0) - (completion.usage?.prompt_tokens_details?.cached_tokens ?? 0),
        outputTokens: completion.usage?.completion_tokens ?? 0,
        cacheReadTokens: completion.usage?.prompt_tokens_details?.cached_tokens ?? 0,
        cacheWriteTokens: 0,
      },
    };
  }
}
