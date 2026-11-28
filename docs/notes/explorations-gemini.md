# Explorations avec Gemini : idées retenues pour le moteur d'arguments

Note de synthèse d'une discussion exploratoire (novembre 2026). Elle remplace la conversation brute, qui n'est pas versionnée : seules les idées ci-dessous font référence. Rien ici n'est une décision : ce sont des pistes pour la V2, à mesurer avec les evals avant d'être adoptées.

## L'idée centrale

Le moteur suit le schéma **entrée → traitement → sortie**, et la langue elle-même sert de structure au traitement.

- **Entrée** : un message en langage naturel.
- **Traitement** : la phrase est décomposée selon sa grammaire (connecteurs, verbes, acteurs, relations), puis passée dans des contrôles logiques (trilemme d'Agrippa, contradictions, dépendances).
- **Sortie** : les prémisses, leurs liens, les problèmes détectés, et la question à poser.

L'hypothèse : la grammaire porte déjà une grande partie de la structure logique. Un « donc » marque une déduction, un verbe sans acteur marque un manque. Lire cette structure améliore l'inférence et la rend vérifiable par du code, sans tout confier au modèle.

## Idées retenues

### 1. Les connecteurs argumentatifs (en cours, V1)

| Famille | Exemples | Indique |
|---|---|---|
| Prémisse | parce que, car, puisque, vu que | Ce qui suit est une raison |
| Conclusion | donc, par conséquent, ainsi, d'où | Ce qui suit est une déduction |
| Condition | si… alors, à condition que | Un lien conditionnel |
| Opposition | mais, pourtant, même si | Une objection ou une concession |
| Certitude | peut-être, probablement, forcément | La force de l'affirmation |

Usage : un indice que le code vérifie, jamais un déclencheur. « Donc » sert souvent de mot de remplissage. « Puisque » présente une raison comme déjà admise : une prémisse introduite ainsi et absente du registre mérite une question.

### 2. La définition de la personne devient l'outil (V2)

Au lieu d'imposer une définition (du temps, de la cause, de « personne »), le moteur prend celle de la personne et vérifie si son raisonnement tient avec ses propres termes. C'est la **critique interne**. Elle est neutre par construction, et c'est la sœur de l'argument par parité.

Règles de rejet d'une définition : contradiction interne, circularité (le terme défini sert à se définir), changement de définition en cours de route.

### 3. Verbe, acteur, patient (V2)

Chaque affirmation se lit comme une action ou un état : un verbe, un acteur, ce qui subit l'action. Un rôle manquant signale une prémisse cachée. Exemple : « la pomme tombe » a un verbe sans acteur ; demander ce qui la fait tomber fait apparaître la règle implicite.

Nom technique : étiquetage des rôles sémantiques.

### 4. Les relations typées (V2)

Une relation s'écrit (A, verbe de relation, B), avec ses propriétés : symétrique ou non, transitive ou non, orientée ou non. Le moteur peut alors détecter un usage incohérent d'une relation, par exemple une relation présentée comme orientée puis utilisée dans les deux sens.

### 5. Le trilemme d'Agrippa comme garde-fou (déjà en partie en V1)

Toute justification finit en régression infinie, en cercle, ou sur un axiome.

| Impasse | Contrôle |
|---|---|
| Cercle | Détection de cycles dans le graphe |
| Régression | Profondeur mesurée dans le TurnLog, limite en V2 |
| Axiome | Prémisses sans base, déclarées comme telles |

### 6. Le contre-exemple et le cas limite (V2)

Une règle générale s'éprouve avec un cas qui respecte ses termes et fait basculer sa conclusion. Un grand nombre de solutions cohérentes peut signaler une catégorie trop large. Rejoint l'argument par parité.

## Ce qui a été écarté ou corrigé

- **Le code TypeScript écrit par Gemini** : conçu sans connaître le schéma, le registre ni les règles du projet. Ne pas le reprendre.
- **Le traitement de la Trinité.** Gemini a d'abord expliqué correctement la distinction théologique entre essence et personnes, puis il a changé d'avis pour aller dans le sens de son interlocuteur. Règle retenue pour le moteur : une position qui **déclare** ses distinctions dès le départ n'est pas rejetée comme contradiction brute. Elle est jugée selon ses propres termes (idée 2), et le moteur pose le choix qu'elle doit assumer. Rejeter d'office violerait le principe de neutralité.
- **La complaisance des modèles en exploration.** Une IA qui ne contredit pas n'est pas une preuve. Pour toute idée issue d'une exploration : demander l'objection la plus forte, puis la mesurer avec les evals.

## Ordre d'adoption

1. V1 : connecteurs comme contrôle des liens « dits » (idée 1).
2. V2, dans l'ordre d'intérêt : critique interne (2), rôles verbe / acteur / patient (3), contre-exemples et parité (6), relations typées (4), limite de régression (5).

Chaque idée est adoptée seulement si elle améliore une référence d'evals, avec des cas symétriques entre les camps.
