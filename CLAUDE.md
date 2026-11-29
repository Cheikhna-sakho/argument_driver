# CLAUDE.md

Conversational, Socratic argument engine: the person debates with an agnostic examiner that defends no side and only judges whether premises and reasoning hold together. First module: "Dieu existe-t-il ?". **This file describes what exists today**; `ROADMAP.md` describes what is planned. When the two disagree, the code and this file are right about the present, `ROADMAP.md` about the plan. `DECISIONS.md` records the design decisions taken from the eval runs.

## Where the project stands

- **Built (V1)**: one module (`modules/existence-de-dieu.json`), the turn loop (one premise at a time, registry of premises, hidden premises, contradictions), the dependency graph between premises and the coherence check (cycles, broken dependencies, rejected conclusions, unpropagated suspensions), the coherence report, the connectors lexicon used to verify "stated" links, two LLM providers (Anthropic, Azure OpenAI), the eval runner with an LLM judge.
- **Screens**: home (subjects, recent conversations), conversation (chat + registry), coherence report.
- **Not built**: everything in `ROADMAP.md` (parity argument, finer language analysis…), a second module, free-text arguments, accounts (recent conversations live in the browser's `localStorage`).

## Structure

pnpm monorepo: `apps/api` (NestJS + Prisma + Postgres), `apps/web` (Next.js App Router), `packages/shared` (`@app/shared`: the DTO types, the module map schema and the premise labels — **the only definition**, imported by both apps, never copied).

Versioned data at the repository root, read by the API at startup: `prompts/system.<version>.md`, `lexicon/connectors.<version>.json`, `modules/*.json`. `evals/` holds the cases, the criteria and the (git-ignored) results.

### API: one folder and one Nest module per domain

```
apps/api/src/
├── main.ts, app.module.ts
├── common/constants/    env.const.ts (default of every optional env variable), paths.const.ts (repo root, data folders)
├── database/            DatabaseService (Prisma client), global module
├── health/              GET /health
├── conversations/       controller, service (the turn: model call, then one transaction), module
│   ├── dtos/            post-message.dto.ts (zod schema of the request body)
│   ├── entities/        conversation.entity.ts (CONVERSATION_DEFAULT_INCLUDE, toConversationDto)
│   ├── turn-rules.ts    what the code accepts from the model's proposals, step advance, outcome
│   ├── turn-output.schema.ts, complete-turn.ts (model call + validation + one retry)
│   └── prompt-builder.ts, step-states.ts
├── coherence/           detect-issues.ts (graph checks), coherence-rules.ts (plans, issue memory), report.ts
├── lexicon/             connectors.ts (analysis of a message), LexiconService, module
├── llm/                 llm-provider.ts (interface), anthropic / azure-openai providers, factory, global module
├── modules/             GET /modules/current, ModulesService (the module map)
├── prompts/             SystemPromptService, module
├── evals/               GET /evals/reference (last complete run), module
│   └── runner/          `pnpm eval`: run-evals.ts (entry point), run-case.ts, checks.ts, judge.ts, cost.ts
└── generated/           Prisma client (git-ignored)
apps/api/prisma/         schema.prisma, migrations
```

- A domain has `<domain>.module.ts`, `<domain>.controller.ts`, `<domain>.service.ts`; request schemas in `dtos/`, Prisma includes and serialization in `entities/`. Pure rules live in their own files next to the service, each with its `.spec.ts`.
- Request bodies are validated with zod (no class-validator in this project).
- A default for an env variable is written once, in `common/constants/env.const.ts`. A path to versioned data comes from `paths.const.ts`.

### Web: thin pages, screens in `templates/`

```
apps/web/src/
├── app/           pages (App Router): they only render a template; globals.css (tokens, reset, element defaults)
├── templates/     screens by domain: <Screen>.tsx, use<Screen>.ts, content.ts, <screen>.module.css, components/<kebab-name>/
│   ├── home/          Home, useHome; components: subject-cards, recent-list, open-by-id
│   ├── conversation/  Conversation, useConversation; components: chat, composer, message-text, registry, step-pills
│   └── report/        Report, useReport; components: report-counters, held-premises, raised-list
├── layouts/       main-layout (top bar)
├── components/    used by two screens or more: pill (Pill, StatusPill), load-state
├── api/           one <domain>.api.ts per API domain (conversations, modules, evals)
├── config/        apiClient.ts: fetch wrapper; every failure becomes an ApiError with a French message
├── constants/     api.ts, routes.ts, storage.ts, content.ts (SHARED_CONTENT)
├── styles/        shared.module.css: classes composed by several component modules
└── utils/         content.ts (interpolate, pluralize), date.ts, recentConversations.ts (localStorage)
```

- **No plain text in the JSX**: the texts of a screen live in the `content.ts` of its template (`HOME_CONTENT`, `CONVERSATION_CONTENT`, `REPORT_CONTENT`: pure `as const` data, `{x}` placeholders filled with `interpolate`, `{ one, many }` entries picked with `pluralize`); texts reused everywhere live in `constants/content.ts`. Texts written by the API (the report's sentences, error messages) are shown as is.
- **No loose class names in the JSX**: a component reads `styles.x` from the `<kebab-name>.module.css` next to it. A class shared by several components is in `styles/shared.module.css` and taken with `composes: x from '…'`. Compose from the shared file directly: a local `composes` does not carry over a class that itself composes from another file.
- A single-use hook or component lives next to its consumer; it moves up to `src/components/` or `src/hooks/` at the second use.
- Types come from `@app/shared`, never redefined in the web app. Imports use the `@/` alias.
- `apps/web/AGENTS.md`: this Next.js version has breaking changes; read `node_modules/next/dist/docs/` before writing Next-specific code.

## Commands

- Everything (Postgres in Docker, shared in watch mode, API, web): `pnpm dev`
- First run: `cp .env.example .env`, `pnpm install`, `pnpm db:up && pnpm db:migrate`
- API tests (Jest, no network): `pnpm --filter @app/api test`
- Type checks: `pnpm --filter @app/api exec tsc --noEmit`, `pnpm --filter @app/web exec tsc --noEmit`
- Build: `pnpm build`. After changing `packages/shared`: `pnpm --filter @app/shared build` (the apps import its `dist/`).
- Evals (**real, paid model calls**): `pnpm eval` — options in `evals/README.md`.

## Absolute rules

1. **The model proposes, the code decides.** Every state change coming from the model (premise status, dependency, step advance, acknowledged issue) is a proposal checked by pure rules (`turn-rules.ts`, `coherence-rules.ts`); a refused proposal is logged in `TurnLog.meta`, never applied.
2. **The model is called before any write.** A turn is one model call, then one transaction: if the call or its validation fails, nothing is saved and the person gets their text back.
3. **The examiner takes no side.** A rule, a prompt change or an eval case is added for both sides (theist and atheist) with the same logical structure; the gap between the two scores measures the symmetry.
4. **No network call in the tests.** Never run `pnpm eval` or any paid call unless I ask.
5. **Secrets stay in `.env`** (git-ignored; `.env.example` is the versioned template). `NEXT_PUBLIC_*` variables reach the browser: never a secret there.
6. **No figure without a source**: a score is only written (README, UI, comments) if it comes from a run under `evals/results/`. The home page reads it from `GET /evals/reference`.

## Conventions

- **Code in English**: identifiers, comments, file and folder names, routes, tables and columns, log messages, test titles.
- **Interface in French**: everything shown to the person (UI texts, error messages returned by the API and displayed as is), and everything sent to the model as language material (prompts, lexicon, module maps, report sentences).
- Prompts, lexicon and module maps are versioned files: a change is a new version (`PROMPT_VERSION`, `LEXICON_VERSION`), measured by an eval run and recorded in `DECISIONS.md`.
- Comments say why, not what. A test title is the rule it locks.
- Work milestone by milestone: propose a short plan, implement it, make the tests pass, then summarise what works and what is left.
- Ask before adding a dependency.
- Commits in English.
