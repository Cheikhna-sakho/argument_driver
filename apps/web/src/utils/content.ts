/**
 * Interpolation of text content (`content.ts` of the templates).
 * Syntax: "Bonjour {name}" + { name: "John" } → "Bonjour John".
 */
export const interpolate = (template: string, vars: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key) => String(vars[key] ?? ''));

/** Picks the form of a `{ one, many }` content entry: French uses the plural above 1 only. */
export const pluralize = (count: number, forms: { one: string; many: string }) =>
  count > 1 ? forms.many : forms.one;
