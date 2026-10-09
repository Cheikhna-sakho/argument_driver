import {
  BadGatewayException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { ConversationDto, TurnResponseDto } from '@app/shared';
import type { Prisma } from '../generated/prisma/client';
import { LLM_PROVIDER, LlmProvider, LlmResponseError } from '../llm/llm-provider';
import { ModuleMapService } from '../module-map/module-map.service';
import { PrismaService } from '../prisma/prisma.service';
import { SystemPromptService } from '../prompts/system-prompt.service';
import { completeTurn, TurnOutputInvalidError } from './complete-turn';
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
  premises: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.ConversationInclude;

type ConversationWithRelations = Prisma.ConversationGetPayload<{
  include: typeof conversationInclude;
}>;

@Injectable()
export class ConversationService {
  private readonly logger = new Logger(ConversationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly modules: ModuleMapService,
    private readonly systemPrompt: SystemPromptService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {}

  async create(): Promise<ConversationDto> {
    const { map } = this.modules;
    const firstStep = map.steps[0];
    const conversation = await this.prisma.conversation.create({
      data: {
        moduleId: map.id,
        currentStepId: firstStep.id,
        // La prémisse de l'étape est insérée par le code, pas par le modèle
        premises: { create: { text: firstStep.premise, author: 'ai', stepId: firstStep.id } },
      },
      include: conversationInclude,
    });
    return this.toDto(conversation);
  }

  async get(id: string): Promise<ConversationDto> {
    return this.toDto(await this.load(id));
  }

  async postMessage(id: string, content: string): Promise<TurnResponseDto> {
    const conversation = await this.load(id);
    const registryBefore: RegistryPremise[] = conversation.premises;
    const { map } = this.modules;

    // 1. Appel au modèle, AVANT toute écriture : en cas d'échec, rien n'est enregistré
    const messages = buildTurnMessages({
      history: conversation.messages.map((m) => ({ role: m.role, content: m.content })),
      stateBlock: buildStateBlock(map, conversation.currentStepId, registryBefore),
      userText: content,
    });
    const turn = await this.callModel(messages);
    const { output } = turn;

    // 2. Le code tranche sur les propositions du modèle
    const plan = planPremiseChanges(
      registryBefore,
      output,
      map.steps.map((s) => s.premise),
    );
    const currentIndex = this.modules.stepIndex(conversation.currentStepId);
    const nextStepId = currentIndex >= 0 ? (map.steps[currentIndex + 1]?.id ?? null) : null;

    // 3. Tout le tour en une transaction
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

      const created: RegistryPremise[] = [];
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

      const updatesById = new Map(plan.updates.map((u) => [u.id, u]));
      const registryAfter: RegistryPremise[] = [
        ...registryBefore.map((p) => {
          const u = updatesById.get(p.id);
          return u ? { ...p, status: u.status, reason: u.reason } : p;
        }),
        ...created,
      ];

      // Cible : id connu, sinon une prémisse créée ce tour avec le même texte.
      // Un id d'étape (ex. "s2") désigne la prémisse de l'étape suivante, résolue plus bas.
      let targetPremiseId =
        registryAfter.find((p) => p.id === output.targetPremise.id)?.id ??
        created.find((p) => p.text.trim() === output.targetPremise.text.trim())?.id ??
        null;

      const decision = decideStep({
        map,
        currentStepId: conversation.currentStepId,
        registryBefore,
        registryAfter,
        targetPremiseId,
        contradiction: output.contradiction !== null,
        hiddenPremiseRaised: raisesHiddenPremise(plan),
      });
      if (decision.advanced) {
        await tx.conversation.update({
          where: { id },
          data: { currentStepId: decision.nextStepId },
        });
        const nextStep = map.steps.find((s) => s.id === decision.nextStepId);
        if (nextStep) {
          const stepPremise = await tx.premise.create({
            data: { conversationId: id, text: nextStep.premise, author: 'ai', stepId: nextStep.id },
          });
          if (output.targetPremise.id === nextStep.id) targetPremiseId = stepPremise.id;
        }
      }

      const stepMismatch = detectStepMismatch({
        nextStepId,
        decision,
        targetPremiseId: output.targetPremise.id,
      });
      const outcome = computeOutcome({
        contradiction: output.contradiction !== null,
        stepMismatch,
        decision,
        plan,
      });
      await tx.turnLog.create({
        data: {
          conversationId: id,
          messageId: aiMessage.id,
          recursionDepth: targetPremiseId ? depthOf(targetPremiseId, registryAfter) : 0,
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
    return {
      id: c.id,
      moduleId: c.moduleId,
      currentStep: step
        ? { id: step.id, premise: step.premise, index: index + 1, total: this.modules.map.steps.length }
        : null,
      messages: c.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        createdAt: m.createdAt.toISOString(),
      })),
      premises: c.premises.map((p) => ({
        id: p.id,
        text: p.text,
        author: p.author,
        kind: p.kind,
        status: p.status,
        reason: p.reason,
        parentId: p.parentId,
        stepId: p.stepId,
        retracted: p.retractedAt !== null,
        createdAt: p.createdAt.toISOString(),
      })),
    };
  }
}
