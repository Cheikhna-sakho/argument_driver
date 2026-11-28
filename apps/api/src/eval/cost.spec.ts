import { costOf, sumCosts } from './cost';

describe('costOf', () => {
  it('compte les lectures et écritures de cache à leur prix (Opus 5.5)', () => {
    // 1M hors cache à 4 $, 1M en sortie à 20 $, 1M lu à 0,20 $, 1M écrit à 5 $
    expect(
      costOf('claude-opus-5-5', { inputTokens: 1e6, outputTokens: 1e6, cacheReadTokens: 1e6, cacheWriteTokens: 1e6 }),
    ).toBeCloseTo(29.2);
  });

  it('rend le coût indisponible pour un modèle inconnu', () => {
    expect(costOf('autre-modele', { inputTokens: 10 })).toBeNull();
    expect(sumCosts([{ model: 'claude-opus-5-5', usage: {} }, { model: 'autre', usage: {} }])).toBeNull();
  });
});
