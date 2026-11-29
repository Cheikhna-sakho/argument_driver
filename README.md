# Moteur d'arguments

Moteur d'analyse d'arguments conversationnel et socratique. L'utilisateur débat avec une IA agnostique :
elle ne défend aucun camp et juge uniquement la solidité des prémisses et du raisonnement.
Premier module : « Dieu existe-t-il ? ».

Évolutions prévues : voir [ROADMAP.md](ROADMAP.md). Décisions issues des evals :
[DECISIONS.md](DECISIONS.md).

## Structure

```
apps/api         API NestJS (port 3001) : un dossier et un module par domaine
apps/web         Front Next.js, App Router (port 3000) : pages fines, écrans dans src/templates/
packages/shared  Types et schémas partagés par l'API et le front (@app/shared)
prompts/         Instructions système versionnées (system.<version>.md)
lexicon/         Lexique des connecteurs argumentatifs (connectors.<version>.json)
modules/         Cartes des modules (chaîne d'étapes et objections)
evals/           Cas, critères et résultats des evals (voir evals/README.md)
```

L'arborescence détaillée, les commandes et les conventions de code sont dans [CLAUDE.md](CLAUDE.md).

## Prérequis

- Node 22+
- pnpm 10
- Docker avec Compose v2

## Lancer le projet

```bash
cp .env.example .env   # puis ajuster si besoin
pnpm install
pnpm db:up && pnpm db:migrate   # première fois : crée les tables
pnpm dev               # Postgres (Docker) + shared (watch) + API + front
```

Explorer la base : `pnpm db:studio`.

- Front : http://localhost:3000
- API : http://localhost:3001/health

Arrêter la base : `pnpm db:down`.

## Vérifier

```bash
pnpm --filter @app/api test                  # tests de l'API (Jest, sans réseau)
pnpm --filter @app/api exec tsc --noEmit     # types de l'API
pnpm --filter @app/web exec tsc --noEmit     # types du front
pnpm build                                   # shared, API et front
```
