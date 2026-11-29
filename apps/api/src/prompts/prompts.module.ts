import { Module } from '@nestjs/common';
import { SystemPromptService } from './system-prompt.service';

@Module({
  providers: [SystemPromptService],
  exports: [SystemPromptService],
})
export class PromptsModule {}
