import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { REPO_ROOT } from '../paths';
import { Lexicon, LexiconSchema } from './connectors';

@Injectable()
export class LexiconService {
  readonly version: string;
  readonly lexicon: Lexicon;

  constructor(config: ConfigService) {
    this.version = config.get<string>('LEXICON_VERSION', 'v1');
    const path = resolve(REPO_ROOT, 'lexicon', `connecteurs.${this.version}.json`);
    // Lexique invalide : l'API refuse de démarrer
    this.lexicon = LexiconSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
  }
}
