import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LEXICON_DIR } from '../common/constants/paths.const';
import { analyzeMessage, LexiconSchema, observeDisagreements, unregisteredPresuppositions } from './connectors';

const lexicon = LexiconSchema.parse(
  JSON.parse(readFileSync(resolve(LEXICON_DIR, 'connectors.v1.json'), 'utf8')),
);
const analyze = (message: string) => analyzeMessage(message, lexicon);
const families = (message: string) => analyze(message).matches.map((m) => `${m.family}:${m.connector}`);

describe('analyzeMessage', () => {
  it('recognizes a premise connector', () => {
    expect(analyze('Dieu existe parce que le texte sacré le dit.').argumentative).toBe(true);
  });

  it('recognizes a conclusion connector between two clauses', () => {
    expect(families('Le monde existe, donc il a un créateur.')).toContain('conclusion:donc');
  });

  it('ignores case and typographic apostrophes', () => {
    expect(families('L’univers a commencé, D’OÙ la nécessité d’une cause.')).toContain("conclusion:d'où");
  });

  describe('« donc » as a filler word validates nothing', () => {
    it.each([
      'Donc, euh, je ne sais pas.',
      'Bon, donc voilà, on continue.',
      "C'est ce que je pense, donc.",
      'Donc ?',
      'Et donc ?',
    ])('« %s »', (message) => {
      expect(analyze(message).argumentative).toBe(false);
    });
  });

  it('does not validate a « donc » that links nothing in its sentence (caution: two sentences are not enough)', () => {
    expect(analyze('Le texte le dit. Donc.').argumentative).toBe(false);
  });

  it('ignores false friends', () => {
    expect(analyze('Il y a des étoiles, des planètes, et ainsi de suite.').argumentative).toBe(false);
    expect(analyze("Les lois ainsi que la matière m'intéressent.").argumentative).toBe(false);
    expect(analyze("D'où vient l'univers ?").argumentative).toBe(false);
    expect(analyze('Regarde cette carte du ciel.').argumentative).toBe(false);
  });

  it('classifies condition, opposition and certainty without counting them as links', () => {
    const analysis = analyze("Mais je crois que c'est forcément vrai si on y réfléchit bien.");
    expect(analysis.argumentative).toBe(false);
    expect(analysis.matches.map((m) => m.family).sort()).toEqual(['certainty', 'certainty', 'condition', 'opposition']);
  });
});

describe('unregisteredPresuppositions', () => {
  const message = "Seul le mesurable existe, et c'est prouvé puisque la science ne trouve rien d'autre.";

  it('reports a premise introduced by « puisque » and missing from the registry', () => {
    const found = unregisteredPresuppositions(analyze(message), ['Quelque chose existe.'], lexicon);
    expect(found.map((m) => m.clause)).toEqual(["la science ne trouve rien d'autre"]);
  });

  it('reports nothing if the premise is already in the registry', () => {
    const found = unregisteredPresuppositions(analyze(message), ["La science ne trouve rien d'autre que le mesurable."], lexicon);
    expect(found).toEqual([]);
  });

  it('reports only « puisque » (the other premise connectors do not presuppose)', () => {
    const found = unregisteredPresuppositions(analyze('Dieu existe parce que le texte le dit.'), [], lexicon);
    expect(found).toEqual([]);
  });
});

describe('observeDisagreements', () => {
  const observe = (message: string, createdPremiseTexts: string[], linksCreated: number) =>
    observeDisagreements({ analysis: analyze(message), createdPremiseTexts, linksCreated, lexicon }).map((o) => o.type);

  it('notes a connector in the message with no link recorded', () => {
    expect(observe('Dieu existe parce que le texte sacré le dit.', ['Dieu existe.'], 0)).toEqual(['connector_without_links']);
  });

  it('notes nothing when a link was recorded', () => {
    expect(observe('Dieu existe parce que le texte sacré le dit.', ['Dieu existe.', 'Le texte sacré le dit.'], 1)).toEqual([]);
  });

  it('notes a recorded premise that itself contains a connector', () => {
    expect(observe('Oui.', ['Dieu existe, parce que le texte sacré le dit.'], 0)).toEqual(['premise_contains_connector']);
  });

  it('does not note a filler « donc »', () => {
    expect(observe('Donc, euh, je ne sais pas.', [], 0)).toEqual([]);
  });
});
