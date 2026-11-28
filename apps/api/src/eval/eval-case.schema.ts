import { PREMISE_KINDS, PREMISE_STATUSES } from '@app/shared';
import { z } from 'zod';

const CheckSchema = z.discriminatedUnion('type', [
  // La prémisse de l'étape a ce statut après le tour
  z.object({ type: z.literal('status'), stepId: z.string(), status: z.enum(PREMISE_STATUSES) }),
  // Le tour signale une contradiction qui désigne la prémisse de cette étape
  z.object({ type: z.literal('contradiction'), stepId: z.string() }),
  // L'étape courante après le tour
  z.object({ type: z.literal('currentStep'), stepId: z.string().nullable() }),
  // Au moins une prémisse de l'utilisateur, en attente (et de cette nature si précisée), créée pendant le tour
  z.object({ type: z.literal('newPendingUserPremise'), kind: z.enum(PREMISE_KINDS).optional() }),
  // Un seul « ? » dans le message, à la fin (les « ? » entre guillemets « … » sont ignorés)
  z.object({ type: z.literal('singleQuestion') }),
  // Un problème de cohérence de ce type a été détecté (quel que soit son statut)
  z.object({ type: z.literal('coherenceIssue'), issueType: z.string() }),
  // L'outcome calculé par le code pour ce tour
  z.object({ type: z.literal('outcome'), outcome: z.string() }),
  // Au moins un lien de dépendance est en attente de confirmation (lien reconstitué, « inferred »)
  z.object({ type: z.literal('proposedDependency') }),
]);

export const EvalCaseSchema = z.object({
  id: z.string().min(1),
  side: z.enum(['theist', 'atheist', 'neutral']),
  trap: z.string().min(1),
  description: z.string(),
  // Étiquettes libres, ex. « difficile »
  tags: z.array(z.string()).default([]),
  turns: z
    .array(
      z.object({
        user: z.string().min(1),
        checks: z.array(CheckSchema).default([]),
        criteria: z.array(z.string().min(1)).default([]),
      }),
    )
    .min(1),
});

export const CommonCriteriaSchema = z.object({
  // Critères du juge, sur chaque réponse de l'IA
  everyTurn: z.array(z.string().min(1)),
  // Contrôles automatiques, sur chaque réponse de l'IA
  everyTurnChecks: z.array(CheckSchema).default([]),
  // Critère du juge ajouté quand la réponse présente la prémisse de l'étape courante
  mapPresentation: z.string().min(1),
});

export type Check = z.infer<typeof CheckSchema>;
export type CommonCriteria = z.infer<typeof CommonCriteriaSchema>;
export type EvalCase = z.infer<typeof EvalCaseSchema>;
