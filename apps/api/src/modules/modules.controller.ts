import { Controller, Get } from '@nestjs/common';
import type { ModuleSummaryDto } from '@app/shared';
import { ModulesService } from './modules.service';

@Controller('modules')
export class ModulesController {
  constructor(private readonly modulesService: ModulesService) {}

  @Get('current')
  current(): ModuleSummaryDto {
    return this.modulesService.summary();
  }
}
