import { Module } from '@nestjs/common';
import { LexiconService } from '../lexicon/lexicon.service';
import { ModuleMapService } from '../module-map/module-map.service';
import { SystemPromptService } from '../prompts/system-prompt.service';
import { ReferenceController } from '../reference/reference.controller';
import { ReferenceService } from '../reference/reference.service';
import { ConversationController } from './conversation.controller';
import { ConversationService } from './conversation.service';

@Module({
  controllers: [ConversationController, ReferenceController],
  providers: [ConversationService, ModuleMapService, SystemPromptService, LexiconService, ReferenceService],
})
export class ConversationModule {}
