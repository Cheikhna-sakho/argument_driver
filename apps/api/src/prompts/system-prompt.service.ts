import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ENV_DEFAULTS } from '../common/constants/env.const';
import { PROMPTS_DIR } from '../common/constants/paths.const';

// System instructions sent to the model, read once at startup from prompts/system.<version>.md.
@Injectable()
export class SystemPromptService {
  readonly version: string;
  readonly text: string;

  constructor(config: ConfigService) {
    this.version = config.get<string>('PROMPT_VERSION', ENV_DEFAULTS.PROMPT_VERSION);
    this.text = readFileSync(resolve(PROMPTS_DIR, `system.${this.version}.md`), 'utf8');
  }
}
