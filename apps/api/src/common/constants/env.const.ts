// Default value of every optional environment variable (see .env.example).
// The only place where they are written: the code never repeats a default.
export const ENV_DEFAULTS = {
  API_PORT: 3001,
  WEB_ORIGIN: 'http://localhost:3000',
  PROMPT_VERSION: 'v6', // prompts/system.<version>.md
  LEXICON_VERSION: 'v1', // lexicon/connectors.<version>.json
  ANTHROPIC_MODEL: 'claude-opus-5-5',
  ANTHROPIC_EFFORT: 'medium',
  EVAL_JUDGE_MODEL: 'claude-sonnet-5-5',
} as const;
