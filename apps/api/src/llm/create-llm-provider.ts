import { ENV_DEFAULTS } from '../common/constants/env.const';
import { AnthropicProvider, AnthropicProviderOptions } from './anthropic.provider';
import { AzureOpenAiProvider } from './azure-openai.provider';
import { LLM_PROVIDER_NAMES, LlmProvider, LlmProviderName } from './llm-provider';

// Reads an environment variable: ConfigService in prod, plain object in tests
export type EnvReader = (key: string) => string | undefined;

const ANTHROPIC_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

export class LlmConfigError extends Error {}

function required(env: EnvReader, key: string): string {
  const value = env(key);
  if (!value) {
    throw new LlmConfigError(`Variable d'environnement manquante : ${key}`);
  }
  return value;
}

export function createLlmProvider(env: EnvReader): LlmProvider {
  const name = env('LLM_PROVIDER');
  if (!LLM_PROVIDER_NAMES.includes(name as LlmProviderName)) {
    throw new LlmConfigError(
      `LLM_PROVIDER invalide : "${name ?? ''}" (attendu : ${LLM_PROVIDER_NAMES.join(' | ')})`,
    );
  }

  if (name === 'anthropic') {
    const effort = env('ANTHROPIC_EFFORT') ?? ENV_DEFAULTS.ANTHROPIC_EFFORT;
    if (!ANTHROPIC_EFFORTS.includes(effort as AnthropicProviderOptions['effort'])) {
      throw new LlmConfigError(
        `ANTHROPIC_EFFORT invalide : "${effort}" (attendu : ${ANTHROPIC_EFFORTS.join(' | ')})`,
      );
    }
    return new AnthropicProvider({
      apiKey: required(env, 'ANTHROPIC_API_KEY'),
      model: env('ANTHROPIC_MODEL') ?? ENV_DEFAULTS.ANTHROPIC_MODEL,
      effort: effort as AnthropicProviderOptions['effort'],
    });
  }

  return new AzureOpenAiProvider({
    endpoint: required(env, 'AZURE_OPENAI_ENDPOINT'),
    apiKey: required(env, 'AZURE_OPENAI_API_KEY'),
    deployment: required(env, 'AZURE_OPENAI_DEPLOYMENT'),
    apiVersion: required(env, 'AZURE_OPENAI_API_VERSION'),
  });
}
