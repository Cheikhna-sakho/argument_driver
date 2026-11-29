import { Module } from '@nestjs/common';
import { EvalsController } from './evals.controller';
import { EvalsService } from './evals.service';

// Only the read side of the evals (the reference shown on the home page).
// The runner (`pnpm eval`) lives in runner/ and is not part of the API.
@Module({
  controllers: [EvalsController],
  providers: [EvalsService],
})
export class EvalsModule {}
