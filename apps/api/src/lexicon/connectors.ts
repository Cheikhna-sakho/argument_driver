import { z } from 'zod';

// Analyse des connecteurs argumentatifs d'un message, à partir d'un lexique versionné.
// Le connecteur est un indice vérifié, jamais un déclencheur : le code ne crée aucune arête à
// partir d'un connecteur seul, il vérifie seulement qu'un lien déclaré « dit par la personne »
// s'appuie sur un connecteur de prémisse ou de conclusion présent dans son message.

const ConnectorSchema = z.object({
  text: z.string().min(1),
  // Contenu requis dans la même phrase : après le connecteur, des deux côtés, ou aucun
  requires: z.enum(['after', 'both', 'none']),
  // La prémisse introduite est présentée comme acquise (« puisque »)
  presupposes: z.boolean().default(false),
  // Tournures où le mot n'est pas un connecteur (« ainsi que », « donc voilà »)
  exclusions: z.array(z.string()).default([]),
});

export const FAMILIES = ['premise', 'conclusion', 'condition', 'opposition', 'certainty'] as const;
export type Family = (typeof FAMILIES)[number];

export const LexiconSchema = z.object({
  version: z.number().int().positive(),
  language: z.string(),
  fillerWords: z.array(z.string()),
  stopwords: z.array(z.string()),
  families: z.object(
    Object.fromEntries(
      FAMILIES.map((f) => [f, z.object({ description: z.string(), connectors: z.array(ConnectorSchema) })]),
    ) as Record<Family, z.ZodObject<{ description: z.ZodString; connectors: z.ZodArray<typeof ConnectorSchema> }>>,
  ),
});

export type Lexicon = z.infer<typeof LexiconSchema>;

export interface ConnectorMatch {
  family: Family;
  connector: string;
  // Phrase où il apparaît, et ce qui suit le connecteur jusqu'à la fin de la proposition
  sentence: string;
  clause: string;
  presupposes: boolean;
}

export interface MessageAnalysis {
  matches: ConnectorMatch[];
  // Un connecteur de prémisse ou de conclusion, employé comme tel, est présent
  argumentative: boolean;
}

const normalize = (text: string) => text.toLowerCase().replace(/[’']/g, "'");
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
const words = (text: string) => normalize(text).match(/[\p{L}'-]+/gu) ?? [];

function contentWordCount(text: string, lexicon: Lexicon): number {
  const fillers = new Set(lexicon.fillerWords);
  return words(text).filter((w) => w.replace(/'/g, '').length >= 2 && !fillers.has(w)).length;
}

export function analyzeMessage(message: string, lexicon: Lexicon): MessageAnalysis {
  const matches: ConnectorMatch[] = [];
  // Phrases : un connecteur n'agit que dans sa phrase
  const sentences = normalize(message)
    .split(/[.!?;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const family of FAMILIES) {
    for (const c of lexicon.families[family].connectors) {
      const pattern = new RegExp(`(?<![\\p{L}'])${escape(normalize(c.text))}(?![\\p{L}])`, 'gu');
      for (const sentence of sentences) {
        for (const m of sentence.matchAll(pattern)) {
          const start = m.index!;
          const end = start + m[0].length;
          const excluded = c.exclusions.some((ex) => {
            const exPattern = new RegExp(`(?<![\\p{L}'])${escape(normalize(ex))}(?![\\p{L}])`, 'u');
            const window = sentence.slice(Math.max(0, start - 20), end + 30);
            return exPattern.test(window);
          });
          if (excluded) continue;
          const before = sentence.slice(0, start);
          const clause = sentence.slice(end).split(/,/)[0].trim();
          const after = sentence.slice(end);
          const hasBefore = contentWordCount(before, lexicon) >= 2;
          const hasAfter = contentWordCount(after, lexicon) >= 2;
          const ok = c.requires === 'none' || (c.requires === 'after' ? hasAfter : hasBefore && hasAfter);
          if (!ok) continue;
          matches.push({ family, connector: c.text, sentence, clause, presupposes: c.presupposes });
        }
      }
    }
  }
  return {
    matches,
    argumentative: matches.some((m) => m.family === 'premise' || m.family === 'conclusion'),
  };
}

// Prémisses présentées comme acquises (« puisque … ») et absentes du registre
export function unregisteredPresuppositions(
  analysis: MessageAnalysis,
  registryTexts: string[],
  lexicon: Lexicon,
): ConnectorMatch[] {
  const stop = new Set([...lexicon.stopwords, ...lexicon.fillerWords]);
  const content = (text: string) => new Set(words(text).filter((w) => w.length >= 3 && !stop.has(w)));
  return analysis.matches.filter((m) => {
    if (!m.presupposes) return false;
    const clause = content(m.clause);
    if (clause.size === 0) return false;
    // Présente au registre si au moins 60 % de ses mots pleins figurent dans une même prémisse
    return !registryTexts.some((text) => {
      const premise = content(text);
      const shared = [...clause].filter((w) => premise.has(w)).length;
      return shared / clause.size >= 0.6;
    });
  });
}

export type ObservationType = 'connector_without_links' | 'premise_contains_connector';

export interface Observation {
  type: ObservationType;
  detail: string;
}

// Désaccords entre le message et ce que le modèle a enregistré. Le code les note pour les mesurer ;
// il ne crée ni ne modifie rien à partir d'eux.
export function observeDisagreements(params: {
  analysis: MessageAnalysis;
  createdPremiseTexts: string[];
  linksCreated: number;
  lexicon: Lexicon;
}): Observation[] {
  const observations: Observation[] = [];
  const linking = params.analysis.matches.filter((m) => m.family === 'premise' || m.family === 'conclusion');
  if (params.analysis.argumentative && params.linksCreated === 0) {
    observations.push({
      type: 'connector_without_links',
      detail: [...new Set(linking.map((m) => m.connector))].join(', '),
    });
  }
  for (const text of params.createdPremiseTexts) {
    if (analyzeMessage(text, params.lexicon).argumentative) {
      observations.push({ type: 'premise_contains_connector', detail: text });
    }
  }
  return observations;
}
