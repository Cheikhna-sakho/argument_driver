import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import type { EvalReferenceDto } from '@app/shared';
import { z } from 'zod';
import { EVALS_DIR } from '../common/constants/paths.const';

const ScoreSchema = z.object({ passed: z.number(), total: z.number() });

// Summary written by the runner at the end of a run (evals/results/<run>/summary.json).
export const RunSummarySchema = z.object({
  label: z.string(),
  date: z.string(),
  promptVersion: z.string(),
  complete: z.boolean(),
  bySide: z.object({ theist: ScoreSchema, atheist: ScoreSchema, neutral: ScoreSchema }),
});

@Injectable()
export class EvalsService {
  /** Last complete run (no error, every case), or null: nothing is shown then. */
  latestReference(): EvalReferenceDto | null {
    const dir = resolve(EVALS_DIR, 'results');
    if (!existsSync(dir)) return null;
    const summaries = readdirSync(dir)
      .map((run) => resolve(dir, run, 'summary.json'))
      .filter(existsSync)
      .map((file) => RunSummarySchema.safeParse(JSON.parse(readFileSync(file, 'utf8'))))
      .filter((r) => r.success && r.data.complete)
      .map((r) => r.data!)
      .sort((a, b) => b.date.localeCompare(a.date));
    const last = summaries[0];
    return last ? { label: last.label, date: last.date, promptVersion: last.promptVersion, bySide: last.bySide } : null;
  }
}
