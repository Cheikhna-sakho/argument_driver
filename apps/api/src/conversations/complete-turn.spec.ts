import type { LlmProvider, LlmRequest, LlmResponse } from '../llm/llm-provider';
import { LlmResponseError } from '../llm/llm-provider';
import { completeTurn, TurnOutputInvalidError } from './complete-turn';

const validOutput = JSON.stringify({
  message: 'Tu acceptes cette prémisse ?',
  premises: [],
  targetPremise: { id: null, text: 'Quelque chose existe.' },
  contradiction: null,
  retraction: null,
  dependencyDecisions: [],
  acknowledgedIssues: [],
  stepCompleted: false,
});

// Fake provider: returns the planned responses, in order
function fakeProvider(responses: Array<string | Error>): LlmProvider & { calls: number } {
  return {
    name: 'anthropic',
    calls: 0,
    async complete<T>(_req: LlmRequest<T>): Promise<LlmResponse> {
      const next = responses[this.calls++];
      if (next instanceof Error) throw next;
      return { rawText: next, model: 'fake', usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 } };
    },
  };
}

describe('completeTurn', () => {
  it('returns the validated output on the first attempt', async () => {
    const provider = fakeProvider([validOutput]);
    const turn = await completeTurn(provider, 'sys', []);
    expect(turn.attempts).toBe(1);
    expect(turn.output.message).toMatch(/prémisse/);
  });

  it('retries once after invalid JSON', async () => {
    const provider = fakeProvider(['pas du json', validOutput]);
    const turn = await completeTurn(provider, 'sys', []);
    expect(turn.attempts).toBe(2);
    expect(provider.calls).toBe(2);
  });

  it('retries once after an output that does not match the schema', async () => {
    const provider = fakeProvider(['{"message": 42}', validOutput]);
    expect((await completeTurn(provider, 'sys', [])).attempts).toBe(2);
  });

  it('fails clearly after two invalid outputs', async () => {
    const provider = fakeProvider(['{}', '{}']);
    await expect(completeTurn(provider, 'sys', [])).rejects.toThrow(TurnOutputInvalidError);
    expect(provider.calls).toBe(2);
  });

  it('does not retry a model refusal', async () => {
    const provider = fakeProvider([new LlmResponseError('anthropic', 'refusal', 'x'), validOutput]);
    await expect(completeTurn(provider, 'sys', [])).rejects.toThrow(LlmResponseError);
    expect(provider.calls).toBe(1);
  });
});
