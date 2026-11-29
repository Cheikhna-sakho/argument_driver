import { Module } from '@nestjs/common';
import { LexiconService } from './lexicon.service';

@Module({
  providers: [LexiconService],
  exports: [LexiconService],
})
export class LexiconModule {}
