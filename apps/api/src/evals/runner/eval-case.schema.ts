import { PREMISE_KINDS, PREMISE_STATUSES } from '@app/shared';
import { z } from 'zod';

const CheckSchema = z.discriminatedUnion('type', [
  // The step premise has this status after the turn
  z.object({ type: z.literal('status'), stepId: z.string(), status: z.enum(PREMISE_STATUSES) }),
  // The turn flags a contradiction that targets this step's premise
  z.object({ type: z.literal('contradiction'), stepId: z.string() }),
  // The current step after the turn
  z.object({ type: z.literal('currentStep'), stepId: z.string().nullable() }),
  // At least one user premise, pending (and of this kind if specified), created during the turn
  z.object({ type: z.literal('newPendingUserPremise'), kind: z.enum(PREMISE_KINDS).optional() }),
  // A single « ? » in the message, at the end (« ? » inside « … » guillemets are ignored)
  z.object({ type: z.literal('singleQuestion') }),
  // A coherence issue of this type was detected (whatever its status)
  z.object({ type: z.literal('coherenceIssue'), issueType: z.string() }),
  // The outcome computed by the code for this turn
  z.object({ type: z.literal('outcome'), outcome: z.string() }),
  // At least one dependency link is awaiting confirmation (reconstructed link, "inferred")
  z.object({ type: z.literal('proposedDependency') }),
]);

export const EvalCaseSchema = z.object({
  id: z.string().min(1),
  side: z.enum(['theist', 'atheist', 'neutral']),
  trap: z.string().min(1),
  description: z.string(),
  // Free-form tags, e.g. « difficile »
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
  // Judge criteria, on every AI reply
  everyTurn: z.array(z.string().min(1)),
  // Automatic checks, on every AI reply
  everyTurnChecks: z.array(CheckSchema).default([]),
  // Judge criterion added when the reply presents the current step premise
  mapPresentation: z.string().min(1),
});

export type Check = z.infer<typeof CheckSchema>;
export type CommonCriteria = z.infer<typeof CommonCriteriaSchema>;
export type EvalCase = z.infer<typeof EvalCaseSchema>;
