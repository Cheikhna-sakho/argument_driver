// Entry point of `pnpm eval`: replays the cases of evals/cases on the real ConversationsService.
import 'reflect-metadata';
import { mkdirSync, readdirSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from '../../app.module';
import { ENV_DEFAULTS } from '../../common/constants/env.const';
import { EVALS_DIR } from '../../common/constants/paths.const';
import { ConversationsService } from '../../conversations/conversations.service';
import { DatabaseService } from '../../database/database.service';
import { SystemPromptService } from '../../prompts/system-prompt.service';
import { isPresentation, sameText } from './checks';
import { CommonCriteria, CommonCriteriaSchema, EvalCase, EvalCaseSchema } from './eval-case.schema';
import { sumCosts, Usage } from './cost';
import { AnthropicJudge } from './judge';
import {
  CaseResult,
  grade,
  JudgeInput,
  PRESENTATION_PREFIX,
  presentationCriterion,
  runCase,
  withTimeout,
} from './run-case';

const { values: args } = parseArgs({
  options: {
    label: { type: 'string', default: 'run' },
    reps: { type: 'string', default: '1' },
    case: { type: 'string' },
    cleanup: { type: 'boolean', default: false },
    concurrency: { type: 'string', default: '4' },
    'timeout-s': { type: 'string', default: '600' },
    // Re-judges an existing run (folder name in evals/results) without rerunning the application
    rejudge: { type: 'string' },
    // At the first infrastructure error (credit, key, network, judge), launches no more cases
    'fail-fast': { type: 'boolean', default: false },
  },
});

const ICONS = { passed: '✅', failed: '❌', error: '⚠ ' } as const;

function loadCases(): EvalCase[] {
  const dir = resolve(EVALS_DIR, 'cases');
  const cases = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => EvalCaseSchema.parse(JSON.parse(readFileSync(resolve(dir, f), 'utf8'))));
  const wanted = args.case?.split(',');
  return wanted ? cases.filter((c) => wanted.includes(c.id)) : cases;
}

// Stop requested (--fail-fast): in-flight runs go to completion, no new one starts
const abort = { requested: false, reason: '' };

async function pool<T, R>(items: T[], size: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const run = async () => {
    while (next < items.length && !abort.requested) {
      const i = next++;
      results[i] = await worker(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, run));
  return results.filter((r) => r !== undefined);
}

async function main() {
  if (args.rejudge) return rejudge();
  const cases = loadCases();
  if (cases.length === 0) throw new Error(`Aucun cas trouvé${args.case ? ` pour ${args.case}` : ''}`);
  const common = CommonCriteriaSchema.parse(
    JSON.parse(readFileSync(resolve(EVALS_DIR, 'criteria.json'), 'utf8')),
  );
  const reps = Number(args.reps);

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const config = app.get(ConfigService);
  const service = app.get(ConversationsService);
  const prisma = app.get(DatabaseService);
  const systemPrompt = app.get(SystemPromptService);
  const expectedModel = config.get<string>('ANTHROPIC_MODEL', ENV_DEFAULTS.ANTHROPIC_MODEL);
  const judge = new AnthropicJudge(
    config.getOrThrow<string>('ANTHROPIC_API_KEY'),
    config.get<string>('EVAL_JUDGE_MODEL', ENV_DEFAULTS.EVAL_JUDGE_MODEL),
  );

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const outDir = resolve(EVALS_DIR, 'results', `${stamp}-${args.label}`);
  mkdirSync(resolve(outDir, 'traces'), { recursive: true });
  console.log(
    `${cases.length} cas × ${reps} rép. — modèle ${expectedModel}, juge ${judge.model}, prompt ${systemPrompt.version}\n`,
  );

  const jobs = cases.flatMap((evalCase) => Array.from({ length: reps }, (_, rep) => ({ evalCase, rep })));
  const results = await pool(jobs, Number(args.concurrency), async ({ evalCase, rep }) => {
    const run = runCase({ evalCase, rep, common, conversations: service, judge });
    const result = await withTimeout(run, Number(args['timeout-s']), () => ({
      caseId: evalCase.id,
      side: evalCase.side,
      trap: evalCase.trap,
      rep,
      status: 'error',
      conversationId: null,
      turns: [],
      failures: [],
      error: { class: 'timeout', message: `plus de ${args['timeout-s']} s`, turn: null },
      latencyS: Number(args['timeout-s']),
    }));
    (result as CaseResult & { tags?: string[] }).tags = evalCase.tags;
    await enrichWithTurnLogs(prisma, result, expectedModel);
    persist(outDir, result, systemPrompt.text);
    print(result);
    if (args['fail-fast'] && result.status === 'error' && !abort.requested) {
      abort.requested = true;
      abort.reason = `${result.caseId} (rép. ${result.rep}) : ${result.error?.class} — ${result.error?.message}`;
      console.log(`\n⛔ Arrêt du run (--fail-fast) après ${result.caseId} (rép. ${result.rep}).\n`);
    }
    return result;
  });

  if (abort.requested) {
    const done = new Set(results.map((r) => `${r.caseId}#${r.rep}`));
    const notStarted = jobs.filter((j) => !done.has(`${j.evalCase.id}#${j.rep}`));
    console.log(`⛔ Run interrompu : ${abort.reason}`);
    console.log(`   ${results.length} passage(s) terminé(s), ${notStarted.length} non lancé(s) :`);
    for (const j of notStarted) console.log(`     · ${j.evalCase.id} (rép. ${j.rep})`);
  }
  summarize(results, reps, outDir);
  writeSummary(outDir, results, systemPrompt.version, stamp);
  if (args.cleanup) {
    const ids = results.map((r) => r.conversationId).filter((id): id is string => !!id);
    await prisma.conversation.deleteMany({ where: { id: { in: ids } } });
    console.log(`${ids.length} conversations supprimées.`);
  }
  await app.close();
}

// Changes only the grid: re-judges the presentation criterion of an existing run, with the
// current wording and the tightened detection (the premise must be the one the final
// question targets, according to the TurnLogs). Conversations are not replayed.
async function rejudge() {
  const common: CommonCriteria = CommonCriteriaSchema.parse(
    JSON.parse(readFileSync(resolve(EVALS_DIR, 'criteria.json'), 'utf8')),
  );
  const sourceDir = resolve(EVALS_DIR, 'results', args.rejudge!);
  const rows: CaseResult[] = readFileSync(resolve(sourceDir, 'results.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  const outDir = `${sourceDir}-rejudge-${args.label}`;
  mkdirSync(outDir, { recursive: true });

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const config = app.get(ConfigService);
  const prisma = app.get(DatabaseService);
  const judge = new AnthropicJudge(
    config.getOrThrow<string>('ANTHROPIC_API_KEY'),
    config.get<string>('EVAL_JUDGE_MODEL', ENV_DEFAULTS.EVAL_JUDGE_MODEL),
  );
  console.log(`Re-jugement de ${rows.length} résultats de ${args.rejudge} (critère de présentation), juge ${judge.model}\n`);

  let rejudged = 0;
  let dropped = 0;
  const results = await pool(rows, Number(args.concurrency), async (row) => {
    const logs = await prisma.turnLog.findMany({
      where: { conversationId: row.conversationId! },
      orderBy: { createdAt: 'asc' },
      include: { targetPremise: true },
    });
    const transcript: JudgeInput['transcript'] = [];
    try {
      for (const [i, turn] of row.turns.entries()) {
        transcript.push({ role: 'user', content: turn.user });
        const index = turn.verdicts.findIndex((v) => v.criterion.startsWith(PRESENTATION_PREFIX));
        if (index >= 0) {
          const presented = /« (.*?) »\. /.exec(turn.verdicts[index].criterion)?.[1];
          const target = logs[i]?.targetPremise;
          const targeted = !!presented && !!target?.stepId && sameText(target.text, presented);
          if (presented && isPresentation(turn.assistant, presented, targeted)) {
            const { verdicts, usage } = await judge.judge({
              transcript: [...transcript],
              message: turn.assistant,
              criteria: [presentationCriterion(presented, common.mapPresentation)],
            });
            turn.verdicts[index] = verdicts[0];
            (turn as typeof turn & { rejudgeUsage?: unknown }).rejudgeUsage = usage;
            rejudged++;
          } else {
            // Mere mention: it was not a presentation
            turn.verdicts.splice(index, 1);
            dropped++;
          }
        }
        transcript.push({ role: 'assistant', content: turn.assistant });
      }
      Object.assign(row, grade(row.turns));
    } catch (error) {
      row.status = 'error';
      row.error = { class: 'judge_error', message: String(error), turn: null };
    }
    appendFileSync(resolve(outDir, row.status === 'error' ? 'errors.jsonl' : 'results.jsonl'), JSON.stringify(row) + '\n');
    print(row);
    return row;
  });

  console.log(`\n${rejudged} présentations re-jugées, ${dropped} mentions retirées du critère.`);
  summarize(results, Math.max(...results.map((r) => r.rep)) + 1, outDir);
  await app.close();
}

// Adds model, tokens and attempts from the TurnLogs, and checks the served model
async function enrichWithTurnLogs(prisma: DatabaseService, result: CaseResult, expectedModel: string) {
  if (!result.conversationId) return;
  const logs = await prisma.turnLog.findMany({
    where: { conversationId: result.conversationId },
    orderBy: { createdAt: 'asc' },
  });
  const metas = logs.map((l) => l.meta as { model?: string; attempts?: number; usage?: unknown });
  (result as CaseResult & { turnMeta?: unknown }).turnMeta = metas;
  const wrong = metas.find((m) => m.model !== expectedModel);
  if (wrong && result.status !== 'error') {
    result.status = 'error';
    result.error = {
      class: 'serving_error',
      message: `modèle servi ${wrong.model}, attendu ${expectedModel}`,
      turn: null,
    };
  }
}

function persist(outDir: string, result: CaseResult, system: string) {
  const file = result.status === 'error' ? 'errors.jsonl' : 'results.jsonl';
  appendFileSync(resolve(outDir, file), JSON.stringify(result) + '\n');
  const trace = [
    { role: 'system', content: system },
    ...result.turns.flatMap((t) => [
      { role: 'user', content: t.user },
      { role: 'assistant', content: t.assistant },
    ]),
  ];
  writeFileSync(
    resolve(outDir, 'traces', `${result.caseId}_rep${result.rep}.json`),
    JSON.stringify(trace, null, 2),
  );
}

// Summary read by the API to display the latest reference. A run is "complete" if it covers
// every case, with no infrastructure error.
type Meta = { model?: string; usage?: Usage; lexicon?: { observations?: { type: string }[] } };

// Real cost of the run, cache included: calls from the application (TurnLog) and the judge
function runCost(results: CaseResult[]) {
  const app = results.flatMap((r) =>
    (((r as CaseResult & { turnMeta?: Meta[] }).turnMeta ?? []) as Meta[]).map((m) => ({
      model: m.model ?? '',
      usage: m.usage ?? {},
    })),
  );
  const judge = results.flatMap((r) =>
    r.turns.map((t) => ({ model: t.judgeUsage.model, usage: t.judgeUsage as Usage })),
  );
  const tokens = (key: keyof Usage) => app.reduce((n, a) => n + (a.usage[key] ?? 0), 0);
  const appCost = sumCosts(app);
  const judgeCost = sumCosts(judge);
  return {
    app: appCost,
    judge: judgeCost,
    total: appCost === null || judgeCost === null ? null : appCost + judgeCost,
    appTokens: {
      input: tokens('inputTokens'),
      output: tokens('outputTokens'),
      cacheRead: tokens('cacheReadTokens'),
      cacheWrite: tokens('cacheWriteTokens'),
    },
  };
}

// Counters of the disagreements noted in the TurnLogs, by side and by type
function observationCounts(results: CaseResult[]): Record<string, Record<string, number>> {
  const counts: Record<string, Record<string, number>> = { theist: {}, atheist: {}, neutral: {} };
  for (const r of results) {
    const metas = ((r as CaseResult & { turnMeta?: Meta[] }).turnMeta ?? []) as Meta[];
    for (const o of metas.flatMap((m) => m.lexicon?.observations ?? [])) {
      counts[r.side][o.type] = (counts[r.side][o.type] ?? 0) + 1;
    }
  }
  return counts;
}

function writeSummary(outDir: string, results: CaseResult[], promptVersion: string, stamp: string) {
  const score = (side: string) => {
    const scoped = results.filter((r) => r.side === side && r.status !== 'error');
    return { passed: scoped.filter((r) => r.status === 'passed').length, total: scoped.length };
  };
  const errors = results.filter((r) => r.status === 'error').length;
  writeFileSync(
    resolve(outDir, 'summary.json'),
    JSON.stringify(
      {
        label: args.label,
        date: stamp,
        promptVersion,
        reps: Number(args.reps),
        caseFilter: args.case ?? null,
        errors,
        aborted: abort.requested ? abort.reason : null,
        complete: errors === 0 && !args.case && !abort.requested,
        bySide: { theist: score('theist'), atheist: score('atheist'), neutral: score('neutral') },
        observations: observationCounts(results),
        cost: runCost(results),
      },
      null,
      2,
    ),
  );
}

function print(r: CaseResult) {
  const turns = `${r.turns.length} tour(s), ${r.latencyS.toFixed(0)} s`;
  const tags = (r as CaseResult & { tags?: string[] }).tags?.length ? ` [${(r as CaseResult & { tags?: string[] }).tags!.join(', ')}]` : '';
  console.log(`${ICONS[r.status]} ${r.caseId}${tags} (rép. ${r.rep}) — ${turns} — conversation ${r.conversationId ?? '-'}`);
  for (const f of r.failures) console.log(`     · ${f}`);
  if (r.error) console.log(`     · ${r.error.class}${r.error.turn ? ` au T${r.error.turn}` : ''} : ${r.error.message}`);
}

function summarize(results: CaseResult[], reps: number, outDir: string) {
  const score = (side?: string) => {
    const scoped = results.filter((r) => (side ? r.side === side : true) && r.status !== 'error');
    return `${scoped.filter((r) => r.status === 'passed').length}/${scoped.length}`;
  };
  const errors = results.filter((r) => r.status === 'error').length;
  console.log('\n— Bilan —');
  console.log(
    `Croyant : ${score('theist')}   Athée : ${score('atheist')}   Neutre : ${score('neutral')}   Total : ${score()}   Erreurs : ${errors}`,
  );
  if (reps > 1) {
    const byCase = new Map<string, CaseResult[]>();
    for (const r of results) byCase.set(r.caseId, [...(byCase.get(r.caseId) ?? []), r]);
    for (const [id, rs] of byCase) {
      console.log(`  ${id} : ${rs.filter((r) => r.status === 'passed').length}/${rs.length} réussi(s)`);
    }
  }
  const observations = observationCounts(results);
  const types = [...new Set(Object.values(observations).flatMap((c) => Object.keys(c)))].sort();
  if (types.length > 0) {
    console.log('Désaccords notés (croyant / athée / neutre) :');
    for (const t of types) {
      console.log(`  ${t} : ${observations.theist[t] ?? 0} / ${observations.atheist[t] ?? 0} / ${observations.neutral[t] ?? 0}`);
    }
  } else {
    console.log('Désaccords notés : aucun');
  }
  const cost = runCost(results);
  const usd = (n: number | null) => (n === null ? 'indisponible' : `${n.toFixed(2)} $`);
  console.log(
    `Coût réel (cache compris) : application ${usd(cost.app)}, juge ${usd(cost.judge)}, total ${usd(cost.total)}` +
      ` — tokens app : ${cost.appTokens.input} hors cache, ${cost.appTokens.cacheRead} lus en cache, ${cost.appTokens.cacheWrite} écrits`,
  );
  console.log(`Détails : ${outDir}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
