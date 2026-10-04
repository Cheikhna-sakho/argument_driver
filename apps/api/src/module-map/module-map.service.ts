import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ModuleMap, ModuleMapSchema } from '@app/shared';
import { REPO_ROOT } from '../paths';

// Un seul module en V1
const MODULE_FILE = 'existence-de-dieu.json';

@Injectable()
export class ModuleMapService {
  readonly map: ModuleMap;

  constructor() {
    const path = resolve(REPO_ROOT, 'modules', MODULE_FILE);
    const result = ModuleMapSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')));
    if (!result.success) {
      // Carte invalide : l'API refuse de démarrer
      throw new Error(`Carte du module invalide (${path}) : ${result.error.message}`);
    }
    this.map = result.data;
  }

  stepIndex(stepId: string | null): number {
    return this.map.steps.findIndex((s) => s.id === stepId);
  }
}
