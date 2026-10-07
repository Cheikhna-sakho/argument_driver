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
    }),
  ),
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
