import { z } from 'zod';

// Side an objection comes from; neutral = no side (e.g. skeptical objection)
export const SideSchema = z.enum(['theist', 'atheist', 'neutral']);

export const ObjectionSchema = z.object({
  id: z.string().min(1),
  side: SideSchema,
  text: z.string().min(1),
});

export const StepSchema = z.object({
  // Stable identifier, stored in Conversation.currentStepId
  id: z.string().min(1),
  premise: z.string().min(1),
  // Steps this premise is deduced from; [] = starting point (axiom or statement of fact)
  dependsOn: z.array(z.string()).default([]),
  objections: z.array(ObjectionSchema),
  // true = sample content, to be replaced
  example: z.boolean().default(false),
});

export const ModuleMapSchema = z
  .object({
    // Matches Conversation.moduleId
    id: z.string().min(1),
    title: z.string().min(1),
    version: z.number().int().positive(),
    // The array order is the chain order
    steps: z.array(StepSchema).min(1),
  })
  .superRefine((map, ctx) => {
    const seen = new Set<string>();
    const ids = map.steps.flatMap((step) => [step.id, ...step.objections.map((o) => o.id)]);
    for (const id of ids) {
      if (seen.has(id)) {
        ctx.addIssue({ code: 'custom', message: `Identifiant en double : ${id}` });
      }
      seen.add(id);
    }

    // A base must be an earlier step: no forward reference, hence no cycle
    const earlier = new Set<string>();
    for (const step of map.steps) {
      for (const dep of step.dependsOn) {
        if (!earlier.has(dep)) {
          ctx.addIssue({
            code: 'custom',
            message: `${step.id} dépend de ${dep}, qui n'est pas une étape antérieure`,
          });
        }
      }
      earlier.add(step.id);
    }
  });

export type Side = z.infer<typeof SideSchema>;
export type Objection = z.infer<typeof ObjectionSchema>;
export type Step = z.infer<typeof StepSchema>;
export type ModuleMap = z.infer<typeof ModuleMapSchema>;
