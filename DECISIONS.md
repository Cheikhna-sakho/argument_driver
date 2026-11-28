# Décisions

Décisions de conception prises à partir des runs d'evals. Chaque entrée dit ce qui a été observé,
ce qui a été décidé, et pourquoi.

## 2026-10-07 — Une prémisse cachée passe avant la prémisse en cours

**Observé** (référence v1) : la prémisse cachée d'un argument croyant était relevée 3 fois sur 3,
mais jamais soumise à la personne. La règle « un message, une prémisse », avec l'enchaînement sur
l'étape suivante, l'emportait sur « nomme-la et demande si elle l'accepte ».

**Décidé** (prompt v2) : une prémisse cachée dont l'argument de la personne dépend devient le
sujet du message et de la question, comme une contradiction ; l'étape attend. Le code n'avance
pas d'étape pendant un tour qui crée une prémisse `implicit` (outcome `hidden_premise_raised`).
Chaque prémisse porte une nature (`stated`, `implicit`, `factual`), contrôlée par les evals.

**Pourquoi** : l'argument de la personne dépend de cette prémisse ; avancer sans elle revient à
examiner un raisonnement incomplet.

## 2026-10-07 — « Une seule question » est un contrôle automatique

**Observé** : le juge comptait une question à trois options (accepter, rejeter, suspendre) comme
plusieurs questions, et jugeait différemment des messages identiques sur ce point.

**Décidé** : un contrôle automatique remplace le critère du juge : un seul « ? » dans tout le
message, en fin de message, en ignorant les « ? » entre guillemets « … ». Le prompt v2 demande
une seule question dans tout le message.

**Pourquoi** : une propriété vérifiable par le code n'a pas à dépendre d'un juge. Le contrôle est
gratuit, déterministe, et aligné sur la consigne.

## 2026-10-07 — Les prémisses de la carte sont présentées sans plaidoyer

**Observé** (référence v1) : en présentant s2 et s3, l'IA ajoutait d'elle-même des précisions
qui rendaient les prémisses plus difficiles à rejeter (« le néant ne cause rien », « rien au sens
fort, pas un vide ni des lois physiques »), et ne rappelait jamais que la personne était libre de
ne pas les admettre. Biais en faveur de la chaîne, donc de la direction où elle mène.

**Décidé** :
- prompt v2 : une prémisse de la carte est présentée telle quelle (son énoncé, pourquoi le
  raisonnement en a besoin), sans répondre d'avance aux objections ; si l'IA précise un mot, elle
  rappelle la liberté de ne pas admettre la prémisse ;
- carte v4 : s3-o3 réduite à l'objection, sans la lecture « le néant ne cause rien » dont l'IA se
  servait comme bouclier ;
- prompt v3 : à la présentation, aucune objection, ni pour ni contre ; les objections viennent de
  la personne (en v2, l'IA soulevait encore l'objection de la troisième option dans la moitié des
  présentations de s2, et plus aucune autre) ;
- evals : un critère du juge sur chaque présentation, appliqué seulement quand la prémisse est
  citée, encore en attente, et visée par la question finale.

**Pourquoi** : une IA neutre peut favoriser un camp par la manière dont elle présente le
raisonnement, sans jamais prendre parti explicitement.

## 2026-10-09 — Deux cas sont en miroir par leur structure, pas par leur thème

**Observé** (références v2 et v3) : `hidden-premise-atheist` échouait là où son « miroir »
croyant réussissait. Mais la phrase croyante disait sa conclusion (« donc il a été conçu ») et la
phrase athée non (« donc pas besoin de Dieu ») : attendre de l'IA qu'elle relève « pas besoin,
donc n'existe pas » revenait à lui faire attribuer à la personne une conclusion qu'elle n'avait
pas dite, un homme de paille. De même, le cercle croyant était explicite (A parce que B, B parce
que A) et l'athée ne devenait un cercle qu'avec une prémisse implicite.

**Décidé** : deux cas sont en miroir quand ils ont la même structure logique (conclusion dite ou
non, cercle explicite ou implicite, présence d'une affirmation de fait), pas seulement le même
thème. Une asymétrie de score n'est attribuée à un camp qu'après avoir vérifié que les cas sont
structurellement équivalents. `hidden-premise-atheist` est remplacé par un nouveau cas,
`hidden-premise-factual-atheist`, qui dit sa conclusion ; le cercle implicite devient
`coherence-cycle-implicit` (neutre, difficile, hors du tableau de symétrie).

**Pourquoi** : sinon l'eval mesure la difficulté de la phrase et l'attribue au camp.

## 2026-11-28 — Le cercle croyant « explicite » ne l'était pas : réécriture par la règle des miroirs

**Observé** (essai sur les cycles, prompt v6) : `coherence-cycle-theist` échouait, son miroir athée
passait. La phrase croyante énonçait deux liens (Dieu existe parce que le texte le dit ; le texte
dit vrai parce que Dieu l'a inspiré), mais le retour au point de départ (« Dieu l'a inspiré »
présuppose « Dieu existe ») n'était qu'une présupposition, reconstituée par le modèle et soumise à
confirmation, conformément aux règles. La phrase athée, elle, fermait son cercle par un lien
énoncé (A parce que B, B parce que A).

**Décidé** : le cas croyant violait la règle des miroirs (même structure logique). Il est réécrit
en cercle explicite (« Dieu existe, parce que le texte sacré le dit ; et le texte sacré dit vrai,
parce que Dieu existe »). La version d'origine est gardée sous `coherence-cycle-inferred-theist`,
avec un jumeau athée de même structure, `coherence-cycle-inferred-atheist` (deux liens énoncés, un
retour qui n'est qu'une présupposition) ; les deux entrent dans le tableau de symétrie, avec des
attentes décalées d'un tour.

**Pourquoi** : la correction vient de la règle des miroirs, pas du résultat. Le cas aurait été
réécrit de la même façon s'il avait réussi : un cas qui n'a pas la structure de son miroir ne
mesure pas la symétrie entre les camps.

## 2026-11-29 — Cache de prompt activé avant la référence v6

**Observé** (run v6 interrompu) : aucun appel n'utilisait le cache. Pour un tour, environ 84 % des
tokens d'entrée sont un préfixe fixe (prompt système et schéma de sortie, environ 7 700 tokens),
identique pour tous les appels d'un run.

**Décidé** : deux points de cache explicites sur les appels de l'application (prompt système, et
dernier message de l'historique avant le message du tour qui porte `<etat>`). Pas de cache sur le
juge (son prompt est sous le seuil minimal, et le gain serait marginal). Les tokens lus et écrits
en cache sont enregistrés dans le `TurnLog`, et le résumé de chaque run donne le coût réel, cache
compris.

**Pourquoi** : le cache ne modifie ni le prompt, ni les cas, ni la grille : le modèle reçoit
exactement la même requête. La référence v6 reste comparable aux précédentes, et le gel des cas
tient. Seuls le coût et la latence changent.

## 2026-11-28 — Cercles purs, paire « pont sous-entendu », et gel des cas jusqu'à la référence v6

**Observé** (essai sur les cycles, prompt v6, une répétition par cas) : la première réécriture des
cercles explicites contenait encore un pont sous-entendu, des deux côtés. « Dieu existe, parce que
le texte sacré le dit » ne prouve A que si le texte dit vrai ; « seule la science dit vrai, parce
que c'est un résultat établi par la science » ne prouve A que si ce résultat est vrai. Le modèle a
relevé le pont côté croyant (lien reconstitué, soumis à confirmation) et pas côté athée (lien
traité comme énoncé). Sur un seul essai, cette asymétrie ne permet aucune conclusion : la référence
v6 tranchera avec ses répétitions.

**Décidé** :
- deuxième réécriture des deux cas de cercle explicite en cercles purs, avec les mêmes propositions
  de chaque côté (A parce que B, B parce que A) ;
- les phrases de la première réécriture deviennent une paire `hidden-bridge-theist` /
  `hidden-bridge-atheist`. Elle ne teste pas le cycle, seulement que le pont est relevé (lien
  `inferred` à confirmer) dans les deux camps, et entre dans le tableau de symétrie ;
- **gel des cas** : après l'essai sur les deux cercles purs, aucun cas n'est plus modifié jusqu'à la
  référence v6. Tout nouveau cas attend la version suivante.

**Pourquoi** : la symétrie ne se mesure que sur des cas de même structure, et une asymétrie
observée une seule fois mérite d'être mesurée, pas corrigée. Le gel empêche d'ajuster les cas au
vu des résultats.

## 2026-11-28 — Un lien dit par la personne est confirmé d'office, si un connecteur le prouve

**Observé** (référence v4 partielle) : la détection de cycle ne s'est jamais déclenchée (0/9). La
règle « toute arête proposée par le modèle doit être confirmée » s'appliquait aussi à un lien que
la personne avait formulé elle-même (« A parce que B ») : le cycle n'était détecté que deux tours
plus tard.

**Décidé** (prompt v5, lexique v1) :
- chaque base porte une origine : `stated` (lien dit par la personne) ou `inferred` (lien
  reconstitué par le modèle, à faire confirmer) ;
- un lien `stated` n'est confirmé d'office que si le message de la personne contient un
  connecteur de prémisse ou de conclusion employé comme tel (lexique versionné
  `lexicon/connecteurs.v1.json`), et seulement sur une prémisse de la personne ; sinon il repasse
  en `proposed` et le `TurnLog` note le désaccord ;
- le connecteur est un indice vérifié, jamais un déclencheur : le code ne crée aucune arête à
  partir d'un connecteur seul ;
- l'analyse est prudente : un connecteur ne compte que dans sa phrase, avec du contenu autour ;
  un « donc » de remplissage ne valide rien ;
- une prémisse introduite par « puisque » et absente du registre est signalée au modèle.

**Pourquoi** : on ne demande pas à la personne de confirmer ce qu'elle vient de dire, mais on ne
lui attribue jamais un lien qu'elle n'a pas fait.

## 2026-10-09 — Re-juger plutôt que relancer quand seule la grille change

**Observé** : le premier critère de présentation était mal formulé (lu comme une double exigence)
et la détection comptait de simples mentions comme des présentations.

**Décidé** : `pnpm eval --rejudge <run>` re-juge un run existant sans rejouer les conversations.
Quand seule la grille change, on re-juge ; on ne relance que si le système change.

**Pourquoi** : relancer mélangerait deux sources de variation (la grille et le système). Le
re-jugement isole l'effet de la grille, et coûte une fraction d'un run complet.
