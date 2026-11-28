import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { AnthropicProvider, buildAnthropicRequest } from './anthropic.provider';

const options = { model: 'claude-opus-5-5', effort: 'medium' as const };
const schema = z.object({ message: z.string() });

describe('buildAnthropicRequest', () => {
  it('met en cache le prompt système et le dernier message de l’historique, pas le message du tour', () => {
    const request = buildAnthropicRequest(
      {
        system: 'SYSTEM',
        schema,
        schemaName: 's',
        messages: [
          { role: 'user', content: 'u1' },
          { role: 'assistant', content: 'a1' },
          { role: 'user', content: '<etat>…</etat> u2' },
        ],
      },
      options,
    );
    expect(request.system).toEqual([{ type: 'text', text: 'SYSTEM', cache_control: { type: 'ephemeral' } }]);
    expect(request.messages[0]).toEqual({ role: 'user', content: 'u1' });
    expect(request.messages[1]).toEqual({
      role: 'assistant',
      content: [{ type: 'text', text: 'a1', cache_control: { type: 'ephemeral' } }],
    });
    expect(request.messages[2]).toEqual({ role: 'user', content: '<etat>…</etat> u2' });
  });

  it('au premier tour, seul le prompt système porte un point de cache', () => {
    const request = buildAnthropicRequest(
      { system: 'SYSTEM', schema, schemaName: 's', messages: [{ role: 'user', content: 'u1' }] },
      options,
    );
    expect(request.messages).toEqual([{ role: 'user', content: 'u1' }]);
    expect(request.system[0].cache_control).toEqual({ type: 'ephemeral' });
  });
});

describe('AnthropicProvider', () => {
  it('rapporte séparément les tokens hors cache, lus et écrits en cache', async () => {
    const fakeClient = {
      messages: {
        create: async () => ({
          stop_reason: 'end_turn',
          stop_details: null,
          model: 'claude-opus-5-5',
          content: [{ type: 'text', text: '{"message":"ok"}' }],
          usage: { input_tokens: 400, output_tokens: 50, cache_read_input_tokens: 7700, cache_creation_input_tokens: 120 },
        }),
      },
    } as unknown as Anthropic;
    const provider = new AnthropicProvider({ apiKey: 'x', ...options }, fakeClient);
    const response = await provider.complete({ system: 'S', schema, schemaName: 's', messages: [{ role: 'user', content: 'u' }] });
    expect(response.usage).toEqual({ inputTokens: 400, outputTokens: 50, cacheReadTokens: 7700, cacheWriteTokens: 120 });
  });
});
