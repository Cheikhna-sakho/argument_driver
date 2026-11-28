import { Module } from '@nestjs/common';
import { LexiconService } from '../lexicon/lexicon.service';
import { ModuleMapService } from '../module-map/module-map.service';
import { SystemPromptService } from '../prompts/system-prompt.service';
import { ConversationController } from './conversation.controller';
import { ConversationService } from './conversation.service';

@Module({
  controllers: [ConversationController],
  providers: [ConversationService, ModuleMapService, SystemPromptService, LexiconService],
})
export class ConversationModule {}
