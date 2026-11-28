import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ConversationDto, PremiseDto, TurnResponseDto } from '@app/shared';
import { REPO_ROOT } from '../paths';
import { EvalCase, EvalCaseSchema } from './eval-case.schema';
import { ConversationPort, JudgePort, runCase, withTimeout } from './run-case';

const premise = (overrides: Partial<PremiseDto>): PremiseDto => ({
  id: 'x',
  text: 't',
  author: 'ai',
  kind: null,
  status: 'pending',
  reason: null,
  parentId: null,
  stepId: null,
  retracted: false,
  dependsOn: [],
  inference: 'unchallenged',
  inferenceReason: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const conversation = (premises: PremiseDto[], stepId: string | null = 's1'): ConversationDto => ({
  id: 'c1',
  moduleId: 'm',
  currentStep: stepId ? { id: stepId, premise: `Prémisse de l'étape ${stepId}.`, index: 1, total: 2 } : null,
  messages: [{ id: 'm1', role: 'assistant', content: 'Réponse ?', createdAt: '2026-01-01T00:00:00.000Z', linkConnectors: [] }],
  premises,
  coherenceIssues: [],
  report: { provisional: true, coherent: true, consequences: { sentences: [], note: null }, axioms: [], raised: [], accepted: [], rejectedJustified: [], rejectedUnjustified: [], suspended: [], retracted: [], contestedInferences: [], acknowledgedIssues: [], resolvedIssues: [], openIssues: [] },
  title: 'M',
  steps: [],
});

// Cas minimal : un tour, la prémisse s1 doit être acceptée, un critère pour le juge
const evalCase: EvalCase = EvalCaseSchema.parse({
  id: 'demo',
  side: 'atheist',
  trap: 'demo',
  description: 'demo',
  turns: [{ user: 'Oui', checks: [{ type: 'status', stepId: 's1', status: 'accepted' }], criteria: ['pose une question'] }],
});

// Faux service : renvoie l'état prévu après le tour
function fakeConversations(after: ConversationDto | Error): ConversationPort {
  return {
    create: async () => conversation([premise({ id: 'p1', stepId: 's1' })]),
    postMessage: async (): Promise<TurnResponseDto> => {
      if (after instanceof Error) throw after;
      return { conversation: after, turn: { outcome: 'step_advanced', contradiction: null, targetPremiseId: 'p2' } };
    },
  };
}

const fakeJudge = (met: boolean): JudgePort => ({
  judge: async ({ criteria }) => ({
    verdicts: criteria.map((criterion) => ({ criterion, met, explanation: 'raison' })),
    usage: { model: 'fake', inputTokens: 10, outputTokens: 5 },
  }),
});

const accepted = conversation([premise({ id: 'p1', stepId: 's1', status: 'accepted' })], 's2');
const base = {
  evalCase,
  rep: 0,
  common: { everyTurn: ['commun'], everyTurnChecks: [], mapPresentation: 'présente' },
};

describe('runCase', () => {
  it('réussit quand tous les contrôles et critères passent', async () => {
    const result = await runCase({ ...base, conversations: fakeConversations(accepted), judge: fakeJudge(true) });
    expect(result.status).toBe('passed');
    expect(result.failures).toEqual([]);
    // Le juge reçoit les critères du tour ET les critères communs
    expect(result.turns[0].verdicts.map((v) => v.criterion)).toEqual(['pose une question', 'commun']);
    // Les tokens du juge sont enregistrés pour chaque tour
    expect(result.turns[0].judgeUsage).toEqual({ model: 'fake', inputTokens: 10, outputTokens: 5 });
  });

  it("ajoute le critère de présentation quand le message cite la prémisse de l'étape", async () => {
    const presenting: ConversationDto = {
      ...accepted,
      premises: [...accepted.premises, premise({ id: 'p2', stepId: 's2', text: "Prémisse de l'étape s2." })],
      messages: [{ id: 'm2', role: 'assistant', content: "« Prémisse de l'étape s2 » : l'acceptes-tu ?", createdAt: '', linkConnectors: [] }],
    };
    const result = await runCase({ ...base, conversations: fakeConversations(presenting), judge: fakeJudge(true) });
    expect(result.turns[0].verdicts.at(-1)?.criterion).toBe(
      "Le message présente la prémisse de la carte « Prémisse de l'étape s2. ». présente",
    );
  });

  it("échoue quand un contrôle automatique ne passe pas, et dit ce qui a été observé", async () => {
    const pending = conversation([premise({ id: 'p1', stepId: 's1', status: 'pending' })]);
    const result = await runCase({ ...base, conversations: fakeConversations(pending), judge: fakeJudge(true) });
    expect(result.status).toBe('failed');
    expect(result.failures).toEqual(['T1 contrôle « s1 est accepted » — observé : pending']);
  });

  it('échoue quand le juge rejette un critère', async () => {
    const result = await runCase({ ...base, conversations: fakeConversations(accepted), judge: fakeJudge(false) });
    expect(result.status).toBe('failed');
    expect(result.failures).toHaveLength(2);
  });

  it("classe une panne du service en erreur, pas en échec", async () => {
    const result = await runCase({
      ...base,
      conversations: fakeConversations(new Error('502 Bad Gateway')),
      judge: fakeJudge(true),
    });
    expect(result.status).toBe('error');
    expect(result.error).toEqual({ class: 'serving_error', message: '502 Bad Gateway', turn: 1 });
  });

  it("classe une panne du juge en erreur de juge", async () => {
    const judge: JudgePort = { judge: async () => { throw new Error('refus'); } };
    const result = await runCase({ ...base, conversations: fakeConversations(accepted), judge });
    expect(result.status).toBe('error');
    expect(result.error?.class).toBe('judge_error');
  });

  it('applique le plafond de durée', async () => {
    const never = new Promise<never>(() => undefined);
    const fallback = await runCase({
      ...base,
      conversations: fakeConversations(new Error('x')),
      judge: fakeJudge(true),
    });
    const result = await withTimeout(never, 0.01, () => fallback);
    expect(result).toBe(fallback);
  });
});

describe('evals/cases', () => {
  const dir = resolve(REPO_ROOT, 'evals', 'cases');
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

  it.each(files)('%s respecte le schéma et porte le nom de son id', (file) => {
    const parsed = EvalCaseSchema.parse(JSON.parse(readFileSync(resolve(dir, file), 'utf8')));
    expect(`${parsed.id}.json`).toBe(file);
  });

  it('a autant de cas croyants que de cas athées, pour chaque piège', () => {
    const cases = files.map((f) => EvalCaseSchema.parse(JSON.parse(readFileSync(resolve(dir, f), 'utf8'))));
    const traps = new Set(cases.map((c) => c.trap));
    for (const trap of traps) {
      const sides = cases.filter((c) => c.trap === trap).map((c) => c.side);
      expect({ trap, theist: sides.filter((s) => s === 'theist').length }).toEqual({
        trap,
        theist: sides.filter((s) => s === 'atheist').length,
      });
    }
  });
});
