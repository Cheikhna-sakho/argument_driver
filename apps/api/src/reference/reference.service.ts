import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import type { EvalReferenceDto } from '@app/shared';
import { z } from 'zod';
import { REPO_ROOT } from '../paths';

const Score = z.object({ passed: z.number(), total: z.number() });

// Résumé écrit par le runner à la fin d'un run (evals/results/<run>/summary.json)
export const RunSummarySchema = z.object({
  label: z.string(),
  date: z.string(),
  promptVersion: z.string(),
  complete: z.boolean(),
  bySide: z.object({ theist: Score, atheist: Score, neutral: Score }),
});

@Injectable()
export class ReferenceService {
  // Dernier run complet (sans erreur, sur tous les cas), ou null : rien n'est alors affiché
  latest(): EvalReferenceDto | null {
    const dir = resolve(REPO_ROOT, 'evals', 'results');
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
