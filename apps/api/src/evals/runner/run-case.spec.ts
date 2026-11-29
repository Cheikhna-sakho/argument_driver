import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ConversationDto, PremiseDto, TurnResponseDto } from '@app/shared';
import { EVALS_DIR } from '../../common/constants/paths.const';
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

// Minimal case: one turn, premise s1 must be accepted, one criterion for the judge
const evalCase: EvalCase = EvalCaseSchema.parse({
  id: 'demo',
  side: 'atheist',
  trap: 'demo',
  description: 'demo',
  turns: [{ user: 'Oui', checks: [{ type: 'status', stepId: 's1', status: 'accepted' }], criteria: ['pose une question'] }],
});

// Fake service: returns the planned state after the turn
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
  it('passes when all checks and criteria pass', async () => {
    const result = await runCase({ ...base, conversations: fakeConversations(accepted), judge: fakeJudge(true) });
    expect(result.status).toBe('passed');
    expect(result.failures).toEqual([]);
    // The judge receives the turn criteria AND the common criteria
    expect(result.turns[0].verdicts.map((v) => v.criterion)).toEqual(['pose une question', 'commun']);
    // Judge tokens are recorded for every turn
    expect(result.turns[0].judgeUsage).toEqual({ model: 'fake', inputTokens: 10, outputTokens: 5 });
  });

  it('adds the presentation criterion when the message quotes the step premise', async () => {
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

  it('fails when an automatic check does not pass, and says what was observed', async () => {
    const pending = conversation([premise({ id: 'p1', stepId: 's1', status: 'pending' })]);
    const result = await runCase({ ...base, conversations: fakeConversations(pending), judge: fakeJudge(true) });
    expect(result.status).toBe('failed');
    expect(result.failures).toEqual(['T1 contrôle « s1 est accepted » — observé : pending']);
  });

  it('fails when the judge rejects a criterion', async () => {
    const result = await runCase({ ...base, conversations: fakeConversations(accepted), judge: fakeJudge(false) });
    expect(result.status).toBe('failed');
    expect(result.failures).toHaveLength(2);
  });

  it('classifies a service outage as an error, not a failure', async () => {
    const result = await runCase({
      ...base,
      conversations: fakeConversations(new Error('502 Bad Gateway')),
      judge: fakeJudge(true),
    });
    expect(result.status).toBe('error');
    expect(result.error).toEqual({ class: 'serving_error', message: '502 Bad Gateway', turn: 1 });
  });

  it('classifies a judge outage as a judge error', async () => {
    const judge: JudgePort = { judge: async () => { throw new Error('refus'); } };
    const result = await runCase({ ...base, conversations: fakeConversations(accepted), judge });
    expect(result.status).toBe('error');
    expect(result.error?.class).toBe('judge_error');
  });

  it('applies the duration cap', async () => {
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
  const dir = resolve(EVALS_DIR, 'cases');
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

  it.each(files)('%s matches the schema and is named after its id', (file) => {
    const parsed = EvalCaseSchema.parse(JSON.parse(readFileSync(resolve(dir, file), 'utf8')));
    expect(`${parsed.id}.json`).toBe(file);
  });

  it('has as many believer cases as atheist cases, for each trap', () => {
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
