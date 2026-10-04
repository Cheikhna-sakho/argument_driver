import { resolve } from 'node:path';

// Racine du monorepo : même profondeur depuis src/ (ts-jest) et dist/ (build)
export const REPO_ROOT = resolve(__dirname, '../../..');
