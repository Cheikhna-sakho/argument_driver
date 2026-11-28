import { Controller, Get } from '@nestjs/common';
import type { EvalReferenceDto, ModuleSummaryDto } from '@app/shared';
import { ModuleMapService } from '../module-map/module-map.service';
import { ReferenceService } from './reference.service';

@Controller()
export class ReferenceController {
  constructor(
    private readonly reference: ReferenceService,
    private readonly modules: ModuleMapService,
  ) {}

  @Get('evals/reference')
  latest(): { reference: EvalReferenceDto | null } {
    return { reference: this.reference.latest() };
  }

  @Get('modules/current')
  currentModule(): ModuleSummaryDto {
    const { map } = this.modules;
    return {
      id: map.id,
      title: map.title,
      steps: map.steps.length,
      objections: map.steps.reduce((n, s) => n + s.objections.length, 0),
    };
  }
}
