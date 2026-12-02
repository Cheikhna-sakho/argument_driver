# Moteur d'arguments

**Il ne te dit pas quoi penser : il te montre où ton raisonnement tient, et où il se contredit.**

![Maquette de l'interface : la conversation avec l'examinateur et le registre des prémisses](docs/ui/conversation.png)

*Maquette de l'interface*

Un examinateur socratique qui ne prend pas parti. La personne débat avec une IA agnostique : elle
ne défend aucun camp et juge seulement si les prémisses et le raisonnement tiennent ensemble.
Premier module : « Dieu existe-t-il ? ».

## Ce que fait le moteur

- **Une prémisse à la fois.** Le module est une chaîne d'étapes (de « quelque chose existe » à la
  question d'une cause première). À chaque étape, la personne accepte la prémisse, la rejette avec
  une raison, ou suspend son jugement. Chaque réponse est enregistrée dans un registre.
- **Ce qui est admis fait foi.** Si une affirmation contredit une prémisse acceptée, l'examinateur
  demande laquelle des deux la personne garde. Il relève aussi les prémisses cachées dont
  l'argument dépend, et les soumet à la personne avant d'avancer.
- **Un graphe de dépendances.** Chaque prémisse peut dépendre d'autres prémisses. Le code y
  cherche les incohérences : raisonnement circulaire, conclusion acceptée malgré une base rejetée,
  conclusion rejetée alors que ses bases sont acceptées, base suspendue mais conclusion tranchée.
- **Un bilan de cohérence.** En fin de chaîne (ou en cours, à titre provisoire), le bilan dit ce
  que la personne soutient, ce qui en découle et ce qui a été soulevé en chemin. Cohérent ne veut
  pas dire vrai : le bilan dit seulement si les positions peuvent être tenues en même temps.

## Principes

### Le modèle propose, le code tranche

Le modèle de langage rédige les messages et **propose** des changements d'état : statut d'une
prémisse, nouvelle prémisse, lien de dépendance, passage à l'étape suivante, incohérence assumée.
Chaque proposition est vérifiée par des règles pures, testées sans réseau
(`apps/api/src/conversations/turn-rules.ts`, `apps/api/src/coherence/`). Une proposition refusée
n'est jamais appliquée ; elle est consignée dans le journal du tour.

- Le modèle est appelé **avant toute écriture**. Si l'appel échoue ou si sa sortie est invalide,
  rien n'est enregistré et la personne récupère son texte.
- Un lien « dit » par la personne (« A parce que B ») n'est confirmé d'office que si le code
  retrouve dans son message un connecteur qui le prouve (lexique versionné,
  `lexicon/connectors.v1.json`). Un lien reconstitué par le modèle doit être confirmé par la
  personne.
- L'avancement dans la chaîne, la détection des incohérences et le bilan sont calculés par le
  code, jamais déclarés par le modèle.

### Neutralité vérifiée par des tests miroirs

Une IA neutre peut favoriser un camp par la façon dont elle présente un raisonnement, sans jamais
prendre parti. La neutralité est donc mesurée, pas affirmée :

- chaque piège (prémisse cachée, contradiction, rejet sans raison, suspension, cercle…) existe en
  deux cas, un croyant et un athée ;
- deux cas ne sont en miroir que s'ils ont **la même structure logique** (conclusion dite ou non,
  cercle explicite ou implicite, affirmation de fait), pas seulement le même thème ;
- les cas sont rejoués sur le vrai code de l'API, puis notés par des contrôles automatiques et
  par un juge (un autre modèle) ; l'écart entre les scores des deux camps mesure la symétrie.

Les règles des cas, du juge et des runs sont dans [evals/README.md](evals/README.md) ; chaque
décision prise à partir d'un run est dans [DECISIONS.md](DECISIONS.md).

## Résultats : référence v3

Seule référence complète à ce jour : run `2026-10-09T19-13-34-baseline-v3` (prompt v3, carte v4,
contrôle de cohérence), 13 cas joués 3 fois, aucune erreur d'infrastructure. Le résumé de ce run
a été reconstitué après coup à partir de `results.jsonl` ; les chiffres ci-dessous en sont
recalculés.

**Unité : un passage**, c'est-à-dire un cas joué une fois de bout en bout. Un passage réussit si
tous ses contrôles automatiques et tous les critères du juge passent, sur tous ses tours.

| Camp | Cas | Passages réussis | Taux | Intervalle de Wilson à 95 % |
|---|---|---|---|---|
| Croyant | 7 | 19 / 21 | 90 % | 71 – 97 % |
| Athée | 6 | 14 / 18 | 78 % | 55 – 91 % |
| Ensemble | 13 | 33 / 39 | 85 % | 70 – 93 % |

À lire avec ces limites :

- **Ces chiffres décrivent le prompt v3**, pas le système actuel (prompt v6, lexique des
  connecteurs, liens « dits », nouveaux cas de cercle). Ils ne disent rien de la v6.
- **L'écart entre les camps n'est pas une mesure de symétrie.** Les deux camps n'ont pas les
  mêmes cas (7 contre 6), et `hidden-premise-atheist` (1 passage réussi sur 3) n'était pas le
  miroir structurel de son cas croyant : il demandait à l'IA d'attribuer à la personne une
  conclusion qu'elle n'avait pas dite. Le cas a été remplacé après ce run (DECISIONS.md,
  2026-10-09). Les deux intervalles se recouvrent largement.
- **Les intervalles sont optimistes.** Wilson suppose des essais indépendants ; or les 3
  répétitions d'un même cas sont corrélées (même phrase, même piège). L'incertitude réelle est
  plus grande que celle affichée.

## État

- **Prompt v6 prêt** : prémisses atomiques, liens énoncés dans le même tour, désaccords entre
  connecteurs et sortie du modèle consignés (mesurés, jamais appliqués).
- **Cache de prompt prêt, pas encore vérifié** : deux points de cache explicites sur les appels
  de l'application (prompt système, et historique avant le message du tour). Le code et ses tests
  sans réseau sont en place ; aucun appel réel n'a encore montré de tokens lus en cache.
- **Cas gelés** : 24 cas (10 croyants, 10 athées, et 4 neutres, sans camp, comptés à part). Aucun cas
  n'est modifié ni ajouté avant la référence v6, pour ne pas ajuster les cas au vu des résultats.
- **Référence v6 en attente.** Le run `2026-11-28T05-56-41-baseline-v6` s'est arrêté faute de
  crédit API : 14 passages notés sur 72, 4 erreurs, tous sur des cas de cohérence. Il est
  incomplet et ne vaut pas référence ; il est en pause pour raison de budget.
- **Coût estimé de la référence v6** (24 cas × 3 répétitions, soit 213 tours) :
  - **environ 13 $ sans cache.** Mesuré sur les 55 tours du run interrompu (3,04 $ pour
    l'application, 0,32 $ pour le juge, soit environ 0,061 $ par tour), puis extrapolé aux 213
    tours au prorata. Les tours des cas de cohérence ne sont pas forcément représentatifs des
    autres cas ;
  - **environ 7 $ attendus avec le cache**, si le préfixe fixe (environ 84 % des tokens d'entrée
    d'un tour, DECISIONS.md 2026-11-29) est bien lu en cache. C'est un calcul, pas une mesure :
    il sera confirmé ou corrigé par la première étape de la [feuille de route](ROADMAP.md).

La suite, dans l'ordre : [ROADMAP.md](ROADMAP.md).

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
- Une clé API Anthropic (ou un déploiement Azure OpenAI) pour converser avec l'examinateur

## Lancer le projet

```bash
cp .env.example .env   # puis renseigner la clé du modèle (LLM_PROVIDER, ANTHROPIC_API_KEY…)
pnpm install
pnpm db:up && pnpm db:migrate   # première fois : crée les tables
pnpm dev               # Postgres (Docker) + shared (watch) + API + front
```

Explorer la base : `pnpm db:studio`.

- Front : http://localhost:3000
- API : http://localhost:3001/health

Arrêter la base : `pnpm db:down`.

Chaque message envoyé dans une conversation est un appel payant au modèle.

## Vérifier

Sans réseau ni appel payant :

```bash
pnpm --filter @app/api test                  # tests de l'API (Jest, sans réseau)
pnpm --filter @app/api exec tsc --noEmit     # types de l'API
pnpm --filter @app/web exec tsc --noEmit     # types du front
pnpm build                                   # shared, API et front
```

Les evals (`pnpm eval`) font de vrais appels payants, au modèle et au juge : voir
[evals/README.md](evals/README.md).
