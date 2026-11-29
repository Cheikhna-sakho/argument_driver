import { PREMISE_KINDS, PREMISE_STATUSES } from '@app/shared';
import { z } from 'zod';

// Shape imposed on the model's output. Every field is required (nullable rather than
// optional): Azure OpenAI strict mode requires it.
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
      // Bases the premise depends on (registry ids or step ids). stated: link stated by the
      // person (verified by the code); inferred: link reconstructed by the model, to be confirmed
      dependsOn: z.array(z.object({ ref: z.string(), origin: z.enum(['stated', 'inferred']) })),
      // Contest of the logical link between the premise and its bases
      inference: z.enum(['unchallenged', 'contested_justified', 'contested_unjustified']),
      inferenceReason: z.string().nullable(),
    }),
  ),
  // The person's answer to a proposed dependency
  dependencyDecisions: z.array(
    z.object({
      premiseId: z.string(),
      baseId: z.string(),
      decision: z.enum(['confirmed', 'rejected']),
    }),
  ),
  // Keys of the inconsistencies the person knowingly maintains after they were raised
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
