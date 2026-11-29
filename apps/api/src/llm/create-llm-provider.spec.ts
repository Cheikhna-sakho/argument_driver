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
  it('picks Anthropic when LLM_PROVIDER=anthropic', () => {
    const provider = createLlmProvider(reader(anthropicEnv));
    expect(provider).toBeInstanceOf(AnthropicProvider);
    expect(provider.name).toBe('anthropic');
  });

  it('picks Azure OpenAI when LLM_PROVIDER=azure-openai', () => {
    const provider = createLlmProvider(reader(azureEnv));
    expect(provider).toBeInstanceOf(AzureOpenAiProvider);
    expect(provider.name).toBe('azure-openai');
  });

  it('refuses an unknown provider', () => {
    expect(() => createLlmProvider(reader({ LLM_PROVIDER: 'mistral' }))).toThrow(LlmConfigError);
  });

  it('refuses a missing LLM_PROVIDER variable', () => {
    expect(() => createLlmProvider(reader({}))).toThrow(/LLM_PROVIDER invalide/);
  });

  it('names the missing key (Anthropic)', () => {
    expect(() => createLlmProvider(reader({ LLM_PROVIDER: 'anthropic' }))).toThrow(
      /ANTHROPIC_API_KEY/,
    );
  });

  it('names the missing variable (Azure)', () => {
    const { AZURE_OPENAI_DEPLOYMENT, ...incomplete } = azureEnv;
    expect(() => createLlmProvider(reader(incomplete))).toThrow(/AZURE_OPENAI_DEPLOYMENT/);
  });

  it('refuses an invalid Anthropic effort', () => {
    expect(() =>
      createLlmProvider(reader({ ...anthropicEnv, ANTHROPIC_EFFORT: 'turbo' })),
    ).toThrow(/ANTHROPIC_EFFORT/);
  });
});
