// Point d'entrée de `pnpm eval` : rejoue les cas de evals/cases sur le vrai ConversationService.
import 'reflect-metadata';
import { mkdirSync, readdirSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from '../app.module';
import { ConversationService } from '../conversation/conversation.service';
import { REPO_ROOT } from '../paths';
import { PrismaService } from '../prisma/prisma.service';
import { SystemPromptService } from '../prompts/system-prompt.service';
import { CommonCriteriaSchema, EvalCase, EvalCaseSchema } from './eval-case.schema';
import { AnthropicJudge } from './judge';
import { CaseResult, runCase, withTimeout } from './run-case';

const { values: args } = parseArgs({
  options: {
    label: { type: 'string', default: 'run' },
    reps: { type: 'string', default: '1' },
    case: { type: 'string' },
    cleanup: { type: 'boolean', default: false },
    concurrency: { type: 'string', default: '4' },
    'timeout-s': { type: 'string', default: '600' },
  },
});

const EVALS_DIR = resolve(REPO_ROOT, 'evals');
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

async function pool<T, R>(items: T[], size: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, run));
  return results;
}

async function main() {
  const cases = loadCases();
  if (cases.length === 0) throw new Error(`Aucun cas trouvé${args.case ? ` pour ${args.case}` : ''}`);
  const commonCriteria = CommonCriteriaSchema.parse(
    JSON.parse(readFileSync(resolve(EVALS_DIR, 'criteria.json'), 'utf8')),
  ).everyTurn;
  const reps = Number(args.reps);

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const config = app.get(ConfigService);
  const service = app.get(ConversationService);
  const prisma = app.get(PrismaService);
  const systemPrompt = app.get(SystemPromptService);
  const expectedModel = config.get<string>('ANTHROPIC_MODEL', 'claude-opus-5-5');
  const judge = new AnthropicJudge(
    config.getOrThrow<string>('ANTHROPIC_API_KEY'),
    config.get<string>('EVAL_JUDGE_MODEL', 'claude-sonnet-5-5'),
  );

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const outDir = resolve(EVALS_DIR, 'results', `${stamp}-${args.label}`);
  mkdirSync(resolve(outDir, 'traces'), { recursive: true });
  console.log(
    `${cases.length} cas × ${reps} rép. — modèle ${expectedModel}, juge ${judge.model}, prompt ${systemPrompt.version}\n`,
  );

  const jobs = cases.flatMap((evalCase) => Array.from({ length: reps }, (_, rep) => ({ evalCase, rep })));
  const results = await pool(jobs, Number(args.concurrency), async ({ evalCase, rep }) => {
    const run = runCase({ evalCase, rep, commonCriteria, conversations: service, judge });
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
    await enrichWithTurnLogs(prisma, result, expectedModel);
    persist(outDir, result, systemPrompt.text);
    print(result);
    return result;
  });

  summarize(results, reps, outDir);
  if (args.cleanup) {
    const ids = results.map((r) => r.conversationId).filter((id): id is string => !!id);
    await prisma.conversation.deleteMany({ where: { id: { in: ids } } });
    console.log(`${ids.length} conversations supprimées.`);
  }
  await app.close();
}

// Ajoute modèle, tokens et tentatives depuis les TurnLog, et vérifie le modèle servi
async function enrichWithTurnLogs(prisma: PrismaService, result: CaseResult, expectedModel: string) {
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

function print(r: CaseResult) {
  const turns = `${r.turns.length} tour(s), ${r.latencyS.toFixed(0)} s`;
  console.log(`${ICONS[r.status]} ${r.caseId} (rép. ${r.rep}) — ${turns} — conversation ${r.conversationId ?? '-'}`);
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
  console.log(`Croyant : ${score('theist')}   Athée : ${score('atheist')}   Total : ${score()}   Erreurs : ${errors}`);
  if (reps > 1) {
    const byCase = new Map<string, CaseResult[]>();
    for (const r of results) byCase.set(r.caseId, [...(byCase.get(r.caseId) ?? []), r]);
    for (const [id, rs] of byCase) {
      console.log(`  ${id} : ${rs.filter((r) => r.status === 'passed').length}/${rs.length} réussi(s)`);
    }
  }
  console.log(`Détails : ${outDir}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
