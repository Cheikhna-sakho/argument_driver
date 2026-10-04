import { AnthropicProvider } from './anthropic.provider';
import { AzureOpenAiProvider } from './azure-openai.provider';
import { createLlmProvider, LlmConfigError } from './create-llm-provider';

const anthropicEnv = {
  LLM_PROVIDER: 'anthropic',
  ANTHROPIC_API_KEY: 'test-key',
};

const azureEnv = {
  LLM_PROVIDER: 'azure-openai',
  AZURE_OPENAI_ENDPOINT: 'https://example.openai.azure.com/',
  AZURE_OPENAI_API_KEY: 'test-key',
  AZURE_OPENAI_DEPLOYMENT: 'test-deployment',
  AZURE_OPENAI_API_VERSION: '2024-10-21',
};

const reader = (vars: Record<string, string>) => (key: string) => vars[key];

describe('createLlmProvider', () => {
  it('choisit Anthropic quand LLM_PROVIDER=anthropic', () => {
    const provider = createLlmProvider(reader(anthropicEnv));
    expect(provider).toBeInstanceOf(AnthropicProvider);
    expect(provider.name).toBe('anthropic');
  });

  it('choisit Azure OpenAI quand LLM_PROVIDER=azure-openai', () => {
    const provider = createLlmProvider(reader(azureEnv));
    expect(provider).toBeInstanceOf(AzureOpenAiProvider);
    expect(provider.name).toBe('azure-openai');
  });

  it('refuse un provider inconnu', () => {
    expect(() => createLlmProvider(reader({ LLM_PROVIDER: 'mistral' }))).toThrow(LlmConfigError);
  });

  it('refuse une variable LLM_PROVIDER absente', () => {
    expect(() => createLlmProvider(reader({}))).toThrow(/LLM_PROVIDER invalide/);
  });

  it('nomme la clé manquante (Anthropic)', () => {
    expect(() => createLlmProvider(reader({ LLM_PROVIDER: 'anthropic' }))).toThrow(
      /ANTHROPIC_API_KEY/,
    );
  });

  it('nomme la variable manquante (Azure)', () => {
    const { AZURE_OPENAI_DEPLOYMENT, ...incomplete } = azureEnv;
    expect(() => createLlmProvider(reader(incomplete))).toThrow(/AZURE_OPENAI_DEPLOYMENT/);
  });

  it('refuse un effort Anthropic invalide', () => {
    expect(() =>
      createLlmProvider(reader({ ...anthropicEnv, ANTHROPIC_EFFORT: 'turbo' })),
    ).toThrow(/ANTHROPIC_EFFORT/);
  });
});
