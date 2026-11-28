import {
  BadGatewayException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { CoherenceIssueDto, ConversationDto, Step, TurnResponseDto } from '@app/shared';
import {
  IssueRow,
  openIssues,
  planDependencyChanges,
  planInferenceChanges,
  reconcileIssues,
  validateAcknowledgements,
} from '../coherence/coherence-rules';
import { DependencyEdge, detectIssues, InferenceStatus } from '../coherence/detect-issues';
import { buildCoherenceReport } from '../coherence/report';
import type { Prisma } from '../generated/prisma/client';
import { analyzeMessage, observeDisagreements, unregisteredPresuppositions } from '../lexicon/connectors';
import { LexiconService } from '../lexicon/lexicon.service';
import { LLM_PROVIDER, LlmProvider, LlmResponseError } from '../llm/llm-provider';
import { ModuleMapService } from '../module-map/module-map.service';
import { PrismaService } from '../prisma/prisma.service';
import { SystemPromptService } from '../prompts/system-prompt.service';
import { completeTurn, TurnOutputInvalidError } from './complete-turn';
import { stepStates } from './step-states';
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

const conversationInclude = {
  messages: { orderBy: { createdAt: 'asc' } },
  premises: { orderBy: { createdAt: 'asc' }, include: { dependencies: true } },
  coherenceIssues: { orderBy: { createdAt: 'asc' } },
  turnLogs: { select: { messageId: true, meta: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.ConversationInclude;

type ConversationWithRelations = Prisma.ConversationGetPayload<{
  include: typeof conversationInclude;
}>;

type Tx = Prisma.TransactionClient;

// Prémisse lue en base : la déduction y est toujours renseignée
type StoredPremise = RegistryPremise & { inference: InferenceStatus };

const edgesOf = (c: ConversationWithRelations): DependencyEdge[] =>
  c.premises.flatMap((p) =>
    p.dependencies.map((d) => ({ premiseId: d.premiseId, baseId: d.baseId, status: d.status })),
  );

@Injectable()
export class ConversationService {
  private readonly logger = new Logger(ConversationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly modules: ModuleMapService,
    private readonly systemPrompt: SystemPromptService,
    private readonly lexicon: LexiconService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {}

  async create(): Promise<ConversationDto> {
    const { map } = this.modules;
    const firstStep = map.steps[0];
    const conversation = await this.prisma.$transaction(async (tx) => {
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

    // 1. Problèmes de cohérence au début du tour (décalage d'un tour assumé) : le premier est
    //    le sujet prioritaire du message
    const issuesBefore = openIssues(detectIssues(registryBefore, edgesBefore), issueRows);
    const subject = issuesBefore[0] ?? null;

    // Connecteurs du message : indice vérifié pour les liens « dits », et présuppositions
    const analysis = analyzeMessage(content, this.lexicon.lexicon);
    const presuppositions = unregisteredPresuppositions(
      analysis,
      registryBefore.map((p) => p.text),
      this.lexicon.lexicon,
    ).map((m) => m.clause);

    // 2. Appel au modèle, AVANT toute écriture : en cas d'échec, rien n'est enregistré
    const messages = buildTurnMessages({
      history: conversation.messages.map((m) => ({ role: m.role, content: m.content })),
      stateBlock: buildStateBlock(
        map,
        conversation.currentStepId,
        registryBefore,
        edgesBefore,
        issuesBefore,
        // Chaîne terminée : le bilan calculé par le code est transmis au modèle
        conversation.currentStepId === null ? this.toDto(conversation).report : null,
        presuppositions,
      ),
      userText: content,
    });
    const turn = await this.callModel(messages);
    const { output } = turn;

    // 3. Le code tranche sur les propositions du modèle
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

    // 4. Tout le tour en une transaction
    const result = await this.prisma.$transaction(async (tx) => {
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

      // Prémisses
      const created: StoredPremise[] = [];
      for (const c of plan.creates) {
        created.push(
          await tx.premise.create({
            data: {
              conversationId: id,
              text: c.text,
              author: c.author,
              kind: c.kind,
              status: c.status,
              reason: c.reason,
              parentId: c.parentId,
              sourceMessageId: c.author === 'user' ? userMessage.id : aiMessage.id,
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

      // Dépendances : proposées par le modèle, confirmées ou refusées par la personne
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
      await tx.premiseDependency.createMany({ data: dependencyPlan.creates });
      for (const d of dependencyPlan.decisions) {
        await tx.premiseDependency.update({
          where: { premiseId_baseId: { premiseId: d.premiseId, baseId: d.baseId } },
          data: { status: d.status },
        });
      }
      const decided = new Map(dependencyPlan.decisions.map((d) => [`${d.premiseId}|${d.baseId}`, d.status]));
      const edgesAfter: DependencyEdge[] = [
        ...edgesBefore.map((e) => ({ ...e, status: decided.get(`${e.premiseId}|${e.baseId}`) ?? e.status })),
        ...dependencyPlan.creates,
      ];

      // Cible : id connu, sinon une prémisse créée ce tour avec le même texte.
      // Un id d'étape (ex. "s2") désigne la prémisse de l'étape suivante, résolue plus bas.
      let targetPremiseId =
        registryAfter.find((p) => p.id === output.targetPremise.id)?.id ??
        created.find((p) => p.text.trim() === output.targetPremise.text.trim())?.id ??
        null;

      // Une dépendance à confirmer est soumise à la personne comme une prémisse cachée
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

      // Mémoire des problèmes de cohérence, recalculés sur l'état de fin de tour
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
              // Désaccords entre le message et ce que le modèle a enregistré (mesurés, jamais appliqués)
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

  // Prémisse d'une étape, insérée par le code, avec ses arêtes de la carte (confirmées d'office)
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
    // Le sujet a pu être créé ce tour-ci (première détection) ou résolu : on ne compte que s'il existe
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
      // Erreur du SDK du provider (clé invalide, quota, réseau…) : détail complet dans les logs
      this.logger.error(error);
      const name = error instanceof Error ? error.constructor.name : 'UnknownError';
      throw new BadGatewayException(`Appel au modèle (${this.llm.name}) impossible : ${name}`);
    }
  }

  private async load(id: string): Promise<ConversationWithRelations> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id },
      include: conversationInclude,
    });
    if (!conversation) {
      throw new NotFoundException(`Conversation introuvable : ${id}`);
    }
    return conversation;
  }

  private toDto(c: ConversationWithRelations): ConversationDto {
    const index = this.modules.stepIndex(c.currentStepId);
    const step = index >= 0 ? this.modules.map.steps[index] : null;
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
    // Liens « dits » confirmés pendant un tour : on affiche, sous le message de la personne, les
    // connecteurs qui les ont prouvés (vérifiés par le code, pas déclarés par le modèle)
    const statedTurns = new Set(
      c.turnLogs
        .filter((t) => {
          const created = (t.meta as { coherence?: { dependencies?: { created?: { status?: string }[] } } })
            ?.coherence?.dependencies?.created;
          return created?.some((e) => e.status === 'confirmed') ?? false;
        })
        .map((t) => t.messageId),
    );
    const linkConnectorsOf = (index: number) => {
      const next = c.messages[index + 1];
      if (c.messages[index].role !== 'user' || !next || !statedTurns.has(next.id)) return [];
      return analyzeMessage(c.messages[index].content, this.lexicon.lexicon)
        .matches.filter((m) => m.family === 'premise' || m.family === 'conclusion')
        .map((m) => m.connector);
    };
    return {
      id: c.id,
      moduleId: c.moduleId,
      title: this.modules.map.title,
      steps: stepStates(this.modules.map, c.currentStepId, premises),
      currentStep: step
        ? { id: step.id, premise: step.premise, index: index + 1, total: this.modules.map.steps.length }
        : null,
      messages: c.messages.map((m, i) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        createdAt: m.createdAt.toISOString(),
        linkConnectors: [...new Set(linkConnectorsOf(i))],
      })),
      premises,
      coherenceIssues,
      report: buildCoherenceReport(premises, coherenceIssues, {
        // Contradictions relevées au fil de la conversation (seule la prémisse visée est reprise,
        // pas l'explication rédigée par le modèle)
        contradictedIds: c.turnLogs
          .map((t) => (t.meta as { contradiction?: { premiseId?: string } | null })?.contradiction?.premiseId)
          .filter((id): id is string => !!id),
        finished: c.currentStepId === null,
      }),
    };
  }
}
