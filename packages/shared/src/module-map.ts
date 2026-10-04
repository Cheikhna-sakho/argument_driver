import { z } from 'zod';

// Camp d'où vient une objection ; neutral = aucun camp (ex. objection sceptique)
export const SideSchema = z.enum(['theist', 'atheist', 'neutral']);

export const ObjectionSchema = z.object({
  id: z.string().min(1),
  side: SideSchema,
  text: z.string().min(1),
});

export const StepSchema = z.object({
  // Identifiant stable, stocké dans Conversation.currentStepId
  id: z.string().min(1),
  premise: z.string().min(1),
  objections: z.array(ObjectionSchema),
  // true = contenu d'exemple, à remplacer
  example: z.boolean().default(false),
});

export const ModuleMapSchema = z
  .object({
    // Correspond à Conversation.moduleId
    id: z.string().min(1),
    title: z.string().min(1),
    version: z.number().int().positive(),
    // L'ordre du tableau est l'ordre de la chaîne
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
  });

export type Side = z.infer<typeof SideSchema>;
export type Objection = z.infer<typeof ObjectionSchema>;
export type Step = z.infer<typeof StepSchema>;
export type ModuleMap = z.infer<typeof ModuleMapSchema>;
