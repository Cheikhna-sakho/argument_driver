import { PREMISE_KINDS, PREMISE_STATUSES } from '@app/shared';
import { z } from 'zod';

// Forme imposée à la sortie du modèle. Tous les champs sont requis (nullable plutôt
// qu'optional) : le mode strict d'Azure OpenAI l'exige.
export const TurnOutputSchema = z.object({
  message: z.string(),
  premises: z.array(
    z.object({
      id: z.string().nullable(),
      text: z.string(),
      author: z.enum(['user', 'ai']),
      kind: z.enum(PREMISE_KINDS),
      status: z.enum(PREMISE_STATUSES),
      reason: z.string().nullable(),
      parentId: z.string().nullable(),
      // Bases dont la prémisse dépend (ids du registre ou ids d'étapes). stated : lien dit par la
      // personne (vérifié par le code) ; inferred : lien reconstitué par le modèle, à faire confirmer
      dependsOn: z.array(z.object({ ref: z.string(), origin: z.enum(['stated', 'inferred']) })),
      // Contestation du lien logique entre la prémisse et ses bases
      inference: z.enum(['unchallenged', 'contested_justified', 'contested_unjustified']),
      inferenceReason: z.string().nullable(),
    }),
  ),
  // Réponse de la personne à une dépendance proposée
  dependencyDecisions: z.array(
    z.object({
      premiseId: z.string(),
      baseId: z.string(),
      decision: z.enum(['confirmed', 'rejected']),
    }),
  ),
  // Clés des incohérences que la personne maintient sciemment après qu'elles ont été soulevées
  acknowledgedIssues: z.array(z.string()),
  targetPremise: z.object({
    id: z.string().nullable(),
    text: z.string(),
  }),
  contradiction: z
    .object({
      premiseId: z.string(),
      explanation: z.string(),
    })
    .nullable(),
  retraction: z
    .object({
      premiseId: z.string(),
      reason: z.string(),
    })
    .nullable(),
  stepCompleted: z.boolean(),
});

export type TurnOutput = z.infer<typeof TurnOutputSchema>;
