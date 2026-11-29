// Short premise labels, shared by the API and the UI: the step for a map premise
// (s3), otherwise p1, p2… in creation order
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
