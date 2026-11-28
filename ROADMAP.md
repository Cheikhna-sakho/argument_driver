# Feuille de route

Notes pour les versions suivantes. Rien de ce qui est décrit ici n'est encore implémenté.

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
