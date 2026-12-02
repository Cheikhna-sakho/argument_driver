# Feuille de route

Rien de ce qui est décrit ici n'est encore fait. L'état actuel est dans la section « État » du
[README](README.md).

## Étapes restantes, dans l'ordre

Chaque étape attend la précédente. Les étapes 1 et 2 font des appels payants : elles ne sont
lancées que sur décision explicite (budget).

### 1. Vérifier le cache de prompt

Le cache est configuré et testé sans réseau, mais aucun appel réel ne l'a encore montré à
l'œuvre.

- Un run court, une répétition, un ou deux cas de plusieurs tours (par exemple
  `pnpm eval --case suspension-theist,suspension-atheist --label cache-check`).
- Attendu : des tokens lus en cache dès le deuxième tour d'une conversation, dans le `TurnLog`
  et dans le coût affiché en fin de run.
- Si rien n'est lu en cache : corriger avant la référence v6, sinon elle coûtera environ le
  double (estimation du README).
- Recalculer le coût estimé de la référence v6 à partir du coût par tour mesuré, et le mettre à
  jour dans le README.

### 2. Référence v6

- `pnpm eval --label baseline-v6 --reps 3 --fail-fast` : les 24 cas gelés, 3 répétitions, sur un
  crédit suffisant pour tout le run (le run du 2026-11-28 s'est arrêté faute de crédit).
- Résultats par camp, en passages, avec leurs intervalles de Wilson, sur des cas en miroir par
  leur structure ; consigner l'analyse dans `DECISIONS.md` et dans le tableau des références de
  `evals/README.md` ; remplacer les résultats v3 du README.
- Points à surveiller, observés sur le run interrompu (trop peu de passages pour conclure) :
  `coherence-cycle-implicit` et les cercles « inférés » (`coherence-cycle-inferred-*`).
- Ensuite seulement : dégeler les cas et ajouter la série suivante (concession, détournement :
  voir `evals/README.md`).

### 3. Déploiement Azure

Rien n'existe encore pour le déploiement : pas d'image Docker de l'API ni du front, le
`docker-compose.yml` ne lance que Postgres.

- Un `Dockerfile` et un `.dockerignore` par app (`apps/api`, `apps/web`), construits depuis la
  racine du monorepo (ils ont besoin de `packages/shared`, et l'API des dossiers `prompts/`,
  `lexicon/` et `modules/`), et un `docker-compose.yml` qui lance les trois services en local.
- Une base PostgreSQL managée, les migrations appliquées au déploiement
  (`prisma migrate deploy`).
- Les secrets (clé du modèle, `DATABASE_URL`) dans la configuration du service, jamais dans
  l'image. `NEXT_PUBLIC_API_URL` est fixée au build du front ; `WEB_ORIGIN` de l'API doit
  correspondre à l'adresse publique du front (CORS).
- Choix du fournisseur de modèle en production (`LLM_PROVIDER` : Anthropic ou Azure OpenAI). Un
  changement de fournisseur ou de modèle est un changement de système : il demande sa propre
  référence d'evals avant d'être présenté comme équivalent.

### 4. V2

Les sections ci-dessous, dans cet ordre : argument par parité, analyse plus fine de la langue,
module « Le libre arbitre existe-t-il ? », module contraire.

## V2 — Argument par parité

Tester la cohérence d'une position en appliquant son principe à un cas parallèle, et voir si la personne accepte la conclusion.

Déroulement :

1. L'IA extrait le principe général derrière une prémisse, et le fait valider par la personne (« si je comprends bien, ton principe est : … »). Sans cet accord, risque d'homme de paille.
2. L'IA construit un cas parallèle où le même principe s'applique, et demande si la personne en accepte la conclusion.
3. Trois sorties honnêtes, enregistrées par le code :
   - `conclusion_accepted` : la personne assume la conclusion, même gênante ;
   - `distinction_given` : elle montre une différence pertinente entre les deux cas ; cette différence devient une prémisse à examiner ;
   - `principle_revised` : elle révise son principe.

   Refuser la conclusion sans donner de différence est signalé comme une incohérence.
4. Le principe et la conclusion du cas parallèle entrent dans le graphe `dependsOn`.

Exemples :

- Athée : « je ne crois que ce qui a une preuve empirique » → la logique, ou la conscience des autres, n'a pas de preuve empirique.
- Croyant : « ma religion est vraie parce que mon texte le dit » → le croyant d'une autre religion dit la même chose de son texte.
- Croyant : « ce qui est ordonné a besoin d'un concepteur » → le concepteur est lui-même ordonné.

Garde-fous :

- Le cas doit être vraiment parallèle. La personne peut contester le parallèle, et l'IA doit le reconnaître quand c'est justifié.
- Le cas peut gêner le raisonnement, jamais humilier la personne.
- Les evals contiennent autant de cas de parité contre des prémisses croyantes que contre des prémisses athées.

Dépend de : graphe `dependsOn` et contrôle de cohérence (V1).

## V2 — Analyse plus fine de la langue

Pistes notées en V1, à ne pas coder avant la V2 (synthèse et ordre d'adoption :
[docs/notes/explorations-gemini.md](docs/notes/explorations-gemini.md)) :

- **Définitions de la personne.** Elle peut définir ses termes (« par Dieu, j'entends … »), et ses
  affirmations sont alors jugées selon ses propres définitions, pas selon un sens imposé.
- **Rôles verbe / agent / patient.** Repérer qui fait quoi à qui dans une phrase (« l'univers est
  créé » : par qui ?) pour faire apparaître une prémisse cachée sur l'agent manquant.
- **Relations typées.** Représenter les affirmations comme (A, relation, B), avec les propriétés
  de chaque relation (symétrie, transitivité), pour vérifier les déductions par le code.
- **Contre-exemples et cas limites.** Tester une prémisse générale par un cas qui la contredit,
  et signaler les cas limites où elle cesse de s'appliquer.

## V2 — Module « Le libre arbitre existe-t-il ? »

Après le déploiement (semaine 6). Deuxième sujet de l'accueil, affiché « Bientôt » en V1.
Avant toute mise en ligne : sa carte (étapes, dépendances, objections des deux camps), puis des
evals symétriques (mêmes pièges, cas en miroir par leur structure logique).

## V2 — Module contraire

Une seule chaîne qui mène à une conclusion rend l'outil structurellement favorable à un camp, même avec une IA neutre. Ajouter un module construit dans l'autre sens (par exemple le problème du mal), avec les mêmes règles et les mêmes evals.
