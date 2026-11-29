import type { CoherenceIssueDto, ConversationDto, ModuleMap } from '@app/shared';
import type { DependencyEdge } from '../../coherence/detect-issues';
import { buildCoherenceReport } from '../../coherence/report';
import type { Prisma } from '../../generated/prisma/client';
import { analyzeMessage, Lexicon } from '../../lexicon/connectors';
import { stepStates } from '../step-states';

export const CONVERSATION_DEFAULT_INCLUDE = {
  messages: { orderBy: { createdAt: 'asc' } },
  premises: { orderBy: { createdAt: 'asc' }, include: { dependencies: true } },
  coherenceIssues: { orderBy: { createdAt: 'asc' } },
  turnLogs: { select: { messageId: true, meta: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.ConversationInclude;

export type ConversationWithRelations = Prisma.ConversationGetPayload<{
  include: typeof CONVERSATION_DEFAULT_INCLUDE;
}>;

// The parts of TurnLog.meta read back when a conversation is serialized.
type TurnLogMeta = {
  contradiction?: { premiseId?: string } | null;
  coherence?: { dependencies?: { created?: { status?: string }[] } };
} | null;

export const edgesOf = (c: ConversationWithRelations): DependencyEdge[] =>
  c.premises.flatMap((p) =>
    p.dependencies.map((d) => ({ premiseId: d.premiseId, baseId: d.baseId, status: d.status })),
  );

// "Stated" links confirmed during a turn: under the person's message we show the connectors
// that proved them (checked by the code, not declared by the model).
function linkConnectors(c: ConversationWithRelations, lexicon: Lexicon): (index: number) => string[] {
  const statedTurns = new Set(
    c.turnLogs
      .filter((t) => {
        const created = (t.meta as TurnLogMeta)?.coherence?.dependencies?.created;
        return created?.some((e) => e.status === 'confirmed') ?? false;
      })
      .map((t) => t.messageId),
  );
  return (index) => {
    const next = c.messages[index + 1];
    if (c.messages[index].role !== 'user' || !next || !statedTurns.has(next.id)) return [];
    const connectors = analyzeMessage(c.messages[index].content, lexicon)
      .matches.filter((m) => m.family === 'premise' || m.family === 'conclusion')
      .map((m) => m.connector);
    return [...new Set(connectors)];
  };
}

/** What the API returns for a conversation: stored rows plus everything the code computes from them. */
export function toConversationDto(c: ConversationWithRelations, map: ModuleMap, lexicon: Lexicon): ConversationDto {
  const index = map.steps.findIndex((s) => s.id === c.currentStepId);
  const step = index >= 0 ? map.steps[index] : null;
  const premises: ConversationDto['premises'] = c.premises.map((p) => ({
    id: p.id,
    text: p.text,
    author: p.author,
    kind: p.kind,
    status: p.status,
    reason: p.reason,
    parentId: p.parentId,
    stepId: p.stepId,
    retracted: p.retractedAt !== null,
    dependsOn: p.dependencies.map((d) => ({ baseId: d.baseId, status: d.status })),
    inference: p.inference,
    inferenceReason: p.inferenceReason,
    createdAt: p.createdAt.toISOString(),
  }));
  const coherenceIssues: ConversationDto['coherenceIssues'] = c.coherenceIssues.map((i) => ({
    key: i.key,
    type: i.type as CoherenceIssueDto['type'],
    premiseIds: i.premiseIds,
    status: i.status,
    raisedCount: i.raisedCount,
  }));
  const linkConnectorsOf = linkConnectors(c, lexicon);
  return {
    id: c.id,
    moduleId: c.moduleId,
    title: map.title,
    steps: stepStates(map, c.currentStepId, premises),
    currentStep: step ? { id: step.id, premise: step.premise, index: index + 1, total: map.steps.length } : null,
    messages: c.messages.map((m, i) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      createdAt: m.createdAt.toISOString(),
      linkConnectors: linkConnectorsOf(i),
    })),
    premises,
    coherenceIssues,
    report: buildCoherenceReport(premises, coherenceIssues, {
      // Contradictions raised along the conversation (only the targeted premise is kept,
      // not the explanation written by the model).
      contradictedIds: c.turnLogs
        .map((t) => (t.meta as TurnLogMeta)?.contradiction?.premiseId)
        .filter((id): id is string => !!id),
      finished: c.currentStepId === null,
    }),
  };
}
