import { resolve } from 'node:path';

// Monorepo root: same depth from src/ (ts-jest) and from dist/ (build).
export const REPO_ROOT = resolve(__dirname, '../../../../..');

// Versioned data read at startup, all at the repository root.
export const PROMPTS_DIR = resolve(REPO_ROOT, 'prompts');
export const LEXICON_DIR = resolve(REPO_ROOT, 'lexicon');
export const MODULES_DIR = resolve(REPO_ROOT, 'modules');
export const EVALS_DIR = resolve(REPO_ROOT, 'evals');
