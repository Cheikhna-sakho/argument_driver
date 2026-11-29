import {
  BadGatewayException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { ConversationDto, Step, TurnResponseDto } from '@app/shared';
import {
  IssueRow,
  openIssues,
  planDependencyChanges,
  planInferenceChanges,
  reconcileIssues,
  validateAcknowledgements,
} from '../coherence/coherence-rules';
import { DependencyEdge, detectIssues, InferenceStatus } from '../coherence/detect-issues';
import type { Prisma } from '../generated/prisma/client';
import { DatabaseService } from '../database/database.service';
import { analyzeMessage, observeDisagreements, unregisteredPresuppositions } from '../lexicon/connectors';
import { LexiconService } from '../lexicon/lexicon.service';
import { LLM_PROVIDER, LlmProvider, LlmResponseError } from '../llm/llm-provider';
import { ModulesService } from '../modules/modules.service';
import { SystemPromptService } from '../prompts/system-prompt.service';
import { completeTurn, TurnOutputInvalidError } from './complete-turn';
import {
  CONVERSATION_DEFAULT_INCLUDE,
  ConversationWithRelations,
  edgesOf,
  toConversationDto,
} from './entities/conversation.entity';
import { buildStateBlock, buildTurnMessages } from './prompt-builder';
import {
  computeOutcome,
  decideStep,
  depthOf,
  detectStepMismatch,
  planPremiseChanges,
  raisesHiddenPremise,
  RegistryPremise,
} from './turn-rules';

type Tx = Prisma.TransactionClient;

// Premise read from the database: the inference is always set there
type StoredPremise = RegistryPremise & { inference: InferenceStatus };

@Injectable()
export class ConversationsService {
  private readonly logger = new Logger(ConversationsService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly modules: ModulesService,
    private readonly systemPrompt: SystemPromptService,
    private readonly lexicon: LexiconService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {}

  async create(): Promise<ConversationDto> {
    const { map } = this.modules;
    const firstStep = map.steps[0];
    const conversation = await this.databaseService.$transaction(async (tx) => {
      const created = await tx.conversation.create({
        data: { moduleId: map.id, currentStepId: firstStep.id },
      });
      await this.insertStepPremise(tx, created.id, firstStep);
      return created;
    });
    return this.get(conversation.id);
  }

  async get(id: string): Promise<ConversationDto> {
    return this.toDto(await this.load(id));
  }

  async postMessage(id: string, content: string): Promise<TurnResponseDto> {
    const conversation = await this.load(id);
    const registryBefore: StoredPremise[] = conversation.premises;
    const edgesBefore = edgesOf(conversation);
    const issueRows: IssueRow[] = conversation.coherenceIssues;
    const { map } = this.modules;

    // 1. Coherence issues at the start of the turn (accepted one-turn lag): the first one is
    //    the priority subject of the message
    const issuesBefore = openIssues(detectIssues(registryBefore, edgesBefore), issueRows);
    const subject = issuesBefore[0] ?? null;

    // Connectors of the message: verified clue for "stated" links, and presuppositions
    const analysis = analyzeMessage(content, this.lexicon.lexicon);
    const presuppositions = unregisteredPresuppositions(
      analysis,
      registryBefore.map((p) => p.text),
      this.lexicon.lexicon,
    ).map((m) => m.clause);

    // 2. Model call, BEFORE any write: on failure, nothing is recorded
    const messages = buildTurnMessages({
      history: conversation.messages.map((m) => ({ role: m.role, content: m.content })),
      stateBlock: buildStateBlock(
        map,
        conversation.currentStepId,
        registryBefore,
        edgesBefore,
        issuesBefore,
        // Chain finished: the report computed by the code is passed to the model
        conversation.currentStepId === null ? this.toDto(conversation).report : null,
        presuppositions,
      ),
      userText: content,
    });
    const turn = await this.callModel(messages);
    const { output } = turn;

    // 3. The code decides on the model's proposals
    const plan = planPremiseChanges(
      registryBefore,
      output,
      map.steps.map((s) => s.premise),
    );
    const registryIds = new Set(registryBefore.map((p) => p.id));
    const inferencePlan = planInferenceChanges({
      registry: registryBefore,
      edges: edgesBefore,
      proposals: output.premises
        .filter((p) => p.id !== null && registryIds.has(p.id))
        .map((p) => ({ id: p.id!, inference: p.inference, inferenceReason: p.inferenceReason })),
    });
    const acknowledgements = validateAcknowledgements(output.acknowledgedIssues, issueRows);
    const currentIndex = this.modules.stepIndex(conversation.currentStepId);
    const nextStepId = currentIndex >= 0 ? (map.steps[currentIndex + 1]?.id ?? null) : null;

    // 4. The whole turn in one transaction
    const result = await this.databaseService.$transaction(async (tx) => {
      const locked = await tx.conversation.updateMany({
        where: { id, version: conversation.version },
        data: { version: { increment: 1 } },
      });
      if (locked.count === 0) {
        throw new ConflictException('La conversation a été modifiée par un autre envoi, recharge-la.');
      }

      const userMessage = await tx.message.create({
        data: { conversationId: id, role: 'user', content },
      });
      const aiMessage = await tx.message.create({
        data: { conversationId: id, role: 'assistant', content: output.message },
      });

      const created = await this.writePremiseChanges(tx, id, plan, inferencePlan, {
        user: userMessage.id,
        ai: aiMessage.id,
      });

      const updatesById = new Map(plan.updates.map((u) => [u.id, u]));
      const inferenceById = new Map(inferencePlan.updates.map((u) => [u.id, u]));
      const registryAfter: StoredPremise[] = [
        ...registryBefore.map((p) => {
          const u = updatesById.get(p.id);
          const i = inferenceById.get(p.id);
          return {
            ...p,
            ...(u ? { status: u.status, reason: u.reason } : {}),
            ...(i ? { inference: i.inference } : {}),
          };
        }),
        ...created,
      ];

      // Dependencies: proposed by the model, confirmed or refused by the person
      const dependencyPlan = planDependencyChanges({
        registry: registryAfter,
        edges: edgesBefore,
        proposals: [
          ...output.premises
            .filter((p) => p.id !== null && registryIds.has(p.id))
            .map((p) => ({ premiseId: p.id!, refs: p.dependsOn })),
          ...plan.creates.map((c, i) => ({ premiseId: created[i].id, refs: c.dependsOn ?? [] })),
        ],
        decisions: output.dependencyDecisions,
        statedAllowed: analysis.argumentative,
      });
      await this.writeDependencyChanges(tx, dependencyPlan);
      const decided = new Map(dependencyPlan.decisions.map((d) => [`${d.premiseId}|${d.baseId}`, d.status]));
      const edgesAfter: DependencyEdge[] = [
        ...edgesBefore.map((e) => ({ ...e, status: decided.get(`${e.premiseId}|${e.baseId}`) ?? e.status })),
        ...dependencyPlan.creates,
      ];

      // Target: known id, otherwise a premise created this turn with the same text.
      // A step id (e.g. "s2") designates the next step's premise, resolved further down.
      let targetPremiseId =
        registryAfter.find((p) => p.id === output.targetPremise.id)?.id ??
        created.find((p) => p.text.trim() === output.targetPremise.text.trim())?.id ??
        null;

      // A dependency to confirm is submitted to the person like a hidden premise
      const hiddenPremiseRaised =
        raisesHiddenPremise(plan) || dependencyPlan.creates.some((e) => e.status === 'proposed');
      const decision = decideStep({
        map,
        currentStepId: conversation.currentStepId,
        registryBefore,
        registryAfter,
        targetPremiseId,
        contradiction: output.contradiction !== null,
        hiddenPremiseRaised,
        coherenceIssueRaised: subject !== null,
      });
      const registryFinal = [...registryAfter];
      const edgesFinal = [...edgesAfter];
      if (decision.advanced) {
        await tx.conversation.update({
          where: { id },
          data: { currentStepId: decision.nextStepId },
        });
        const nextStep = map.steps.find((s) => s.id === decision.nextStepId);
        if (nextStep) {
          const inserted = await this.insertStepPremise(tx, id, nextStep, registryAfter);
          registryFinal.push(inserted.premise);
          edgesFinal.push(...inserted.edges);
          if (output.targetPremise.id === nextStep.id) targetPremiseId = inserted.premise.id;
        }
      }

      // Memory of coherence issues, recomputed on the end-of-turn state
      const reconciliation = reconcileIssues({
        rows: issueRows,
        detected: detectIssues(registryFinal, edgesFinal),
        acknowledged: acknowledgements.accepted,
        subjectKey: subject?.key ?? null,
      });
      await this.applyReconciliation(tx, id, reconciliation);

      const stepMismatch = detectStepMismatch({
        nextStepId,
        decision,
        targetPremiseId: output.targetPremise.id,
      });
      const observations = observeDisagreements({
        analysis,
        createdPremiseTexts: created.map((p) => p.text),
        linksCreated: dependencyPlan.creates.length,
        lexicon: this.lexicon.lexicon,
      });
      const outcome = computeOutcome({
        contradiction: output.contradiction !== null,
        stepMismatch,
        decision,
        plan,
        coherenceSubject: subject?.type ?? null,
      });
      await tx.turnLog.create({
        data: {
          conversationId: id,
          messageId: aiMessage.id,
          recursionDepth: targetPremiseId ? depthOf(targetPremiseId, registryFinal) : 0,
          targetPremiseId,
          outcome,
          meta: {
            promptVersion: this.systemPrompt.version,
            provider: this.llm.name,
            model: turn.llm.model,
            attempts: turn.attempts,
            usage: turn.llm.usage,
            stepId: conversation.currentStepId,
            stepCompletedSuggested: output.stepCompleted,
            stepAdvanced: decision.advanced,
            stepBlocked: decision.blocked,
            stepMismatch,
            targetRaw: output.targetPremise,
            contradiction: output.contradiction,
            retraction: output.retraction,
            rejectedProposals: plan.rejected,
            lexicon: {
              version: this.lexicon.version,
              connectors: analysis.matches.map((m) => `${m.family}:${m.connector}`),
              argumentative: analysis.argumentative,
              presuppositions,
              // Disagreements between the message and what the model recorded (measured, never applied)
              observations,
            },
            coherence: {
              injected: issuesBefore.map((i) => i.key),
              subject: subject?.key ?? null,
              dependencies: { created: dependencyPlan.creates, decisions: dependencyPlan.decisions },
              inference: inferencePlan.updates,
              acknowledged: acknowledgements.accepted,
              reconciliation,
              rejectedProposals: [
                ...dependencyPlan.rejected,
                ...inferencePlan.rejected,
                ...acknowledgements.rejected,
              ],
            },
          } as unknown as Prisma.InputJsonValue,
        },
      });

      return { outcome, targetPremiseId };
    });

    return {
      conversation: await this.get(id),
      turn: {
        outcome: result.outcome,
        contradiction: output.contradiction,
        targetPremiseId: result.targetPremiseId,
      },
    };
  }

  // Writes the premise changes the code accepted for this turn; returns the created premises,
  // in the order of plan.creates.
  private async writePremiseChanges(
    tx: Tx,
    conversationId: string,
    plan: ReturnType<typeof planPremiseChanges>,
    inferencePlan: ReturnType<typeof planInferenceChanges>,
    sourceMessageIds: { user: string; ai: string },
  ): Promise<StoredPremise[]> {
    const created: StoredPremise[] = [];
    for (const c of plan.creates) {
      created.push(
        await tx.premise.create({
          data: {
            conversationId,
            text: c.text,
            author: c.author,
            kind: c.kind,
            status: c.status,
            reason: c.reason,
            parentId: c.parentId,
            sourceMessageId: sourceMessageIds[c.author],
          },
        }),
      );
    }
    for (const u of plan.updates) {
      await tx.premise.update({
        where: { id: u.id },
        data: {
          status: u.status,
          reason: u.reason,
          ...(u.retracted ? { retractedAt: new Date() } : {}),
        },
      });
    }
    for (const u of inferencePlan.updates) {
      await tx.premise.update({
        where: { id: u.id },
        data: { inference: u.inference, inferenceReason: u.inferenceReason },
      });
    }
    return created;
  }

  private async writeDependencyChanges(tx: Tx, plan: ReturnType<typeof planDependencyChanges>) {
    await tx.premiseDependency.createMany({ data: plan.creates });
    for (const d of plan.decisions) {
      await tx.premiseDependency.update({
        where: { premiseId_baseId: { premiseId: d.premiseId, baseId: d.baseId } },
        data: { status: d.status },
      });
    }
  }

  // Premise of a step, inserted by the code, with its map edges (confirmed outright)
  private async insertStepPremise(tx: Tx, conversationId: string, step: Step, registry: RegistryPremise[] = []) {
    const premise = await tx.premise.create({
      data: { conversationId, text: step.premise, author: 'ai', stepId: step.id },
    });
    const bases = step.dependsOn
      .map((stepId) => registry.find((p) => p.stepId === stepId)?.id)
      .filter((baseId): baseId is string => !!baseId);
    const edges = bases.map((baseId) => ({ premiseId: premise.id, baseId, status: 'confirmed' as const }));
    await tx.premiseDependency.createMany({ data: edges });
    return { premise, edges };
  }

  private async applyReconciliation(tx: Tx, conversationId: string, plan: ReturnType<typeof reconcileIssues>) {
    const where = (key: string) => ({ conversationId_key: { conversationId, key } });
    for (const issue of plan.create) {
      await tx.coherenceIssue.create({
        data: { conversationId, key: issue.key, type: issue.type, premiseIds: issue.premiseIds },
      });
    }
    for (const issue of plan.refresh) {
      await tx.coherenceIssue.update({ where: where(issue.key), data: { premiseIds: issue.premiseIds } });
    }
    for (const key of plan.reopen) {
      await tx.coherenceIssue.update({ where: where(key), data: { status: 'open', resolvedAt: null } });
    }
    for (const key of plan.resolve) {
      await tx.coherenceIssue.update({ where: where(key), data: { status: 'resolved', resolvedAt: new Date() } });
    }
    for (const key of plan.acknowledge) {
      await tx.coherenceIssue.update({
        where: where(key),
        data: { status: 'acknowledged', acknowledgedAt: new Date() },
      });
    }
    // The subject may have been created this turn (first detection) or resolved: count only if it exists
    if (plan.raised) {
      await tx.coherenceIssue.updateMany({
        where: { conversationId, key: plan.raised },
        data: { raisedCount: { increment: 1 } },
      });
    }
  }

  private async callModel(messages: Parameters<typeof buildTurnMessages>[0]['history']) {
    try {
      return await completeTurn(this.llm, this.systemPrompt.text, messages);
    } catch (error) {
      if (error instanceof TurnOutputInvalidError || error instanceof LlmResponseError) {
        this.logger.error(error.message);
        throw new BadGatewayException(`Le modèle n'a pas fourni de réponse exploitable : ${error.message}`);
      }
      // Provider SDK error (invalid key, quota, network…): full detail in the logs
      this.logger.error(error);
      const name = error instanceof Error ? error.constructor.name : 'UnknownError';
      throw new BadGatewayException(`Appel au modèle (${this.llm.name}) impossible : ${name}`);
    }
  }

  private async load(id: string): Promise<ConversationWithRelations> {
    const conversation = await this.databaseService.conversation.findUnique({
      where: { id },
      include: CONVERSATION_DEFAULT_INCLUDE,
    });
    if (!conversation) {
      throw new NotFoundException(`Conversation introuvable : ${id}`);
    }
    return conversation;
  }

  private toDto(c: ConversationWithRelations): ConversationDto {
    return toConversationDto(c, this.modules.map, this.lexicon.lexicon);
  }
}
