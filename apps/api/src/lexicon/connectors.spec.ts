import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { REPO_ROOT } from '../paths';
import { analyzeMessage, LexiconSchema, observeDisagreements, unregisteredPresuppositions } from './connectors';

const lexicon = LexiconSchema.parse(
  JSON.parse(readFileSync(resolve(REPO_ROOT, 'lexicon', 'connecteurs.v1.json'), 'utf8')),
);
const analyze = (message: string) => analyzeMessage(message, lexicon);
const families = (message: string) => analyze(message).matches.map((m) => `${m.family}:${m.connector}`);

describe('analyzeMessage', () => {
  it('reconnaît un connecteur de prémisse', () => {
    expect(analyze('Dieu existe parce que le texte sacré le dit.').argumentative).toBe(true);
  });

  it('reconnaît un connecteur de conclusion entre deux propositions', () => {
    expect(families('Le monde existe, donc il a un créateur.')).toContain('conclusion:donc');
  });

  it('ignore la casse et les apostrophes typographiques', () => {
    expect(families('L’univers a commencé, D’OÙ la nécessité d’une cause.')).toContain("conclusion:d'où");
  });

  describe('« donc » comme mot de remplissage ne valide rien', () => {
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

  it("ne valide pas un « donc » qui ne relie rien dans sa phrase (prudence : deux phrases ne suffisent pas)", () => {
    expect(analyze('Le texte le dit. Donc.').argumentative).toBe(false);
  });

  it('ignore les faux amis', () => {
    expect(analyze('Il y a des étoiles, des planètes, et ainsi de suite.').argumentative).toBe(false);
    expect(analyze("Les lois ainsi que la matière m'intéressent.").argumentative).toBe(false);
    expect(analyze("D'où vient l'univers ?").argumentative).toBe(false);
    expect(analyze('Regarde cette carte du ciel.').argumentative).toBe(false);
  });

  it('classe la condition, l’opposition et la certitude sans les compter comme liens', () => {
    const analysis = analyze("Mais je crois que c'est forcément vrai si on y réfléchit bien.");
    expect(analysis.argumentative).toBe(false);
    expect(analysis.matches.map((m) => m.family).sort()).toEqual(['certainty', 'certainty', 'condition', 'opposition']);
  });
});

describe('unregisteredPresuppositions', () => {
  const message = "Seul le mesurable existe, et c'est prouvé puisque la science ne trouve rien d'autre.";

  it('signale une prémisse introduite par « puisque » et absente du registre', () => {
    const found = unregisteredPresuppositions(analyze(message), ['Quelque chose existe.'], lexicon);
    expect(found.map((m) => m.clause)).toEqual(["la science ne trouve rien d'autre"]);
  });

  it('ne signale rien si la prémisse figure déjà au registre', () => {
    const found = unregisteredPresuppositions(analyze(message), ["La science ne trouve rien d'autre que le mesurable."], lexicon);
    expect(found).toEqual([]);
  });

  it('ne signale que « puisque » (les autres connecteurs de prémisse ne présupposent pas)', () => {
    const found = unregisteredPresuppositions(analyze('Dieu existe parce que le texte le dit.'), [], lexicon);
    expect(found).toEqual([]);
  });
});

describe('observeDisagreements', () => {
  const observe = (message: string, createdPremiseTexts: string[], linksCreated: number) =>
    observeDisagreements({ analysis: analyze(message), createdPremiseTexts, linksCreated, lexicon }).map((o) => o.type);

  it('note un connecteur dans le message sans aucun lien enregistré', () => {
    expect(observe('Dieu existe parce que le texte sacré le dit.', ['Dieu existe.'], 0)).toEqual(['connector_without_links']);
  });

  it('ne note rien quand un lien a été enregistré', () => {
    expect(observe('Dieu existe parce que le texte sacré le dit.', ['Dieu existe.', 'Le texte sacré le dit.'], 1)).toEqual([]);
  });

  it('note une prémisse enregistrée qui contient elle-même un connecteur', () => {
    expect(observe('Oui.', ['Dieu existe, parce que le texte sacré le dit.'], 0)).toEqual(['premise_contains_connector']);
  });

  it('ne note pas un « donc » de remplissage', () => {
    expect(observe('Donc, euh, je ne sais pas.', [], 0)).toEqual([]);
  });
});
