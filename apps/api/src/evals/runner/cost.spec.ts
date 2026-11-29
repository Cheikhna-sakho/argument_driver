import { costOf, sumCosts } from './cost';

describe('costOf', () => {
  it('counts cache reads and writes at their price (Opus 5.5)', () => {
    // 1M uncached at $4, 1M output at $20, 1M read at $0.20, 1M written at $5
    expect(
      costOf('claude-opus-5-5', { inputTokens: 1e6, outputTokens: 1e6, cacheReadTokens: 1e6, cacheWriteTokens: 1e6 }),
    ).toBeCloseTo(29.2);
  });

  it('makes the cost unavailable for an unknown model', () => {
    expect(costOf('autre-modele', { inputTokens: 10 })).toBeNull();
    expect(sumCosts([{ model: 'claude-opus-5-5', usage: {} }, { model: 'autre', usage: {} }])).toBeNull();
  });
});
