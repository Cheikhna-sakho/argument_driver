import { Module } from '@nestjs/common';
import { LexiconModule } from '../lexicon/lexicon.module';
import { ModulesModule } from '../modules/modules.module';
import { PromptsModule } from '../prompts/prompts.module';
import { ConversationsController } from './conversations.controller';
import { ConversationsService } from './conversations.service';

@Module({
  imports: [ModulesModule, PromptsModule, LexiconModule],
  controllers: [ConversationsController],
  providers: [ConversationsService],
})
export class ConversationsModule {}
