import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ENV_DEFAULTS } from '../common/constants/env.const';
import { LEXICON_DIR } from '../common/constants/paths.const';
import { Lexicon, LexiconSchema } from './connectors';

// Versioned lexicon of argumentative connectors, read once at startup.
@Injectable()
export class LexiconService {
  readonly version: string;
  readonly lexicon: Lexicon;

  constructor(config: ConfigService) {
    this.version = config.get<string>('LEXICON_VERSION', ENV_DEFAULTS.LEXICON_VERSION);
    const path = resolve(LEXICON_DIR, `connectors.${this.version}.json`);
    // Invalid lexicon: the API refuses to start.
    this.lexicon = LexiconSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
  }
}
