// Coût réel d'un run, cache compris. Prix en dollars par million de tokens (tarifs Anthropic
// publics) ; un modèle absent de la table rend le coût indisponible plutôt qu'estimé faux.
export const PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
};

export interface Usage {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
}

export function costOf(model: string, usage: Usage): number | null {
  const p = PRICES[model];
  if (!p) return null;
  return (
    ((usage.inputTokens ?? 0) * p.input +
      (usage.outputTokens ?? 0) * p.output +
      (usage.cacheReadTokens ?? 0) * p.cacheRead +
      (usage.cacheWriteTokens ?? 0) * p.cacheWrite) /
    1_000_000
  );
}

// Somme des coûts ; null si un seul élément a un modèle inconnu
export function sumCosts(items: { model: string; usage: Usage }[]): number | null {
  let total = 0;
  for (const item of items) {
    const c = costOf(item.model, item.usage);
    if (c === null) return null;
    total += c;
  }
  return total;
}
