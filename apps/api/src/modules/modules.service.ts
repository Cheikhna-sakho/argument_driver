import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ModuleMap, ModuleMapSchema, ModuleSummaryDto } from '@app/shared';
import { MODULES_DIR } from '../common/constants/paths.const';

// A single module in V1.
const MODULE_FILE = 'existence-de-dieu.json';

// Map of the active module (its chain of steps and their objections), read once at startup.
@Injectable()
export class ModulesService {
  readonly map: ModuleMap;

  constructor() {
    const path = resolve(MODULES_DIR, MODULE_FILE);
    const result = ModuleMapSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')));
    if (!result.success) {
      // Invalid map: the API refuses to start.
      throw new Error(`Invalid module map (${path}): ${result.error.message}`);
    }
    this.map = result.data;
  }

  /** Position of a step in the chain, -1 when the chain is over (null) or the id is unknown. */
  stepIndex(stepId: string | null): number {
    return this.map.steps.findIndex((s) => s.id === stepId);
  }

  summary(): ModuleSummaryDto {
    return {
      id: this.map.id,
      title: this.map.title,
      steps: this.map.steps.length,
      objections: this.map.steps.reduce((n, s) => n + s.objections.length, 0),
    };
  }
}
