import { Controller, Get } from '@nestjs/common';
import type { EvalReferenceDto } from '@app/shared';
import { EvalsService } from './evals.service';

@Controller('evals')
export class EvalsController {
  constructor(private readonly evalsService: EvalsService) {}

  @Get('reference')
  reference(): { reference: EvalReferenceDto | null } {
    return { reference: this.evalsService.latestReference() };
  }
}
