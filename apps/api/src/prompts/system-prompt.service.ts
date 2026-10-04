import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { REPO_ROOT } from '../paths';

@Injectable()
export class SystemPromptService {
  readonly version: string;
  readonly text: string;

  constructor(config: ConfigService) {
    this.version = config.get<string>('PROMPT_VERSION', 'v1');
    this.text = readFileSync(resolve(REPO_ROOT, 'prompts', `system.${this.version}.md`), 'utf8');
  }
}
