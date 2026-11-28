// Étiquettes courtes des prémisses, communes à l'API et à l'interface : l'étape pour une prémisse
// de la carte (s3), sinon p1, p2… dans l'ordre de création
export function premiseLabels(premises: { id: string; stepId: string | null }[]): Map<string, string> {
  const labels = new Map<string, string>();
  let n = 0;
  for (const p of premises) labels.set(p.id, p.stepId ?? `p${++n}`);
  return labels;
}

// « s1 », « s1 et s2 », « s1, s2 et s3 »
export function joinLabels(labels: string[]): string {
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} et ${labels.at(-1)}`;
}
