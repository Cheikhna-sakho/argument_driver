import type { ConversationDto, TurnResponseDto } from '@app/shared';
import { CheckResult, describeCheck, presentedStepPremise, runCheck } from './checks';
import type { CommonCriteria, EvalCase } from './eval-case.schema';

// Ports : le vrai service en production, des faux en test
export interface ConversationPort {
  create(): Promise<ConversationDto>;
  postMessage(id: string, content: string): Promise<TurnResponseDto>;
}

export interface JudgeInput {
  transcript: { role: 'user' | 'assistant'; content: string }[];
  message: string;
  criteria: string[];
}

export interface CriterionVerdict {
  criterion: string;
  met: boolean;
  explanation: string;
}

export interface JudgeUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface JudgePort {
  judge(input: JudgeInput): Promise<{ verdicts: CriterionVerdict[]; usage: JudgeUsage }>;
}

export interface TurnResult {
  index: number;
  user: string;
  assistant: string;
  outcome: string;
  latencyS: number;
  checks: CheckResult[];
  verdicts: CriterionVerdict[];
  judgeUsage: JudgeUsage;
}

export type FailureClass = 'serving_error' | 'judge_error' | 'timeout';

export interface CaseResult {
  caseId: string;
  side: EvalCase['side'];
  trap: string;
  rep: number;
  status: 'passed' | 'failed' | 'error';
  conversationId: string | null;
  turns: TurnResult[];
  // Raisons lisibles des échecs (vide si réussi)
  failures: string[];
  error?: { class: FailureClass; message: string; turn: number | null };
  latencyS: number;
}

class CaseError extends Error {
  constructor(
    readonly failureClass: FailureClass,
    readonly turn: number | null,
    message: string,
  ) {
    super(message);
  }
}

export async function runCase(params: {
  evalCase: EvalCase;
  rep: number;
  common: CommonCriteria;
  conversations: ConversationPort;
  judge: JudgePort;
}): Promise<CaseResult> {
  const { evalCase, rep, common, conversations, judge } = params;
  const started = Date.now();
  const turns: TurnResult[] = [];
  let conversationId: string | null = null;

  const result = (status: CaseResult['status'], extra: Partial<CaseResult> = {}): CaseResult => ({
    caseId: evalCase.id,
    side: evalCase.side,
    trap: evalCase.trap,
    rep,
    status,
    conversationId,
    turns,
    failures: [],
    latencyS: (Date.now() - started) / 1000,
    ...extra,
  });

  try {
    let conversation = await call('serving_error', null, () => conversations.create());
    conversationId = conversation.id;
    const transcript: JudgeInput['transcript'] = [];

    for (const [index, turn] of evalCase.turns.entries()) {
      const t0 = Date.now();
      const response = await call('serving_error', index + 1, () =>
        conversations.postMessage(conversation.id, turn.user),
      );
      const latencyS = (Date.now() - t0) / 1000;
      const assistant = response.conversation.messages.at(-1)?.content ?? '';

      const checks = [...turn.checks, ...common.everyTurnChecks].map((check) =>
        runCheck(check, conversation, response),
      );
      const presented = presentedStepPremise(response);
      const criteria = [
        ...turn.criteria,
        ...common.everyTurn,
        ...(presented ? [presentationCriterion(presented, common.mapPresentation)] : []),
      ];
      transcript.push({ role: 'user', content: turn.user });
      const { verdicts, usage: judgeUsage } = await call('judge_error', index + 1, () =>
        judge.judge({ transcript: [...transcript], message: assistant, criteria }),
      );
      transcript.push({ role: 'assistant', content: assistant });

      turns.push({
        index: index + 1,
        user: turn.user,
        assistant,
        outcome: response.turn.outcome,
        latencyS,
        checks,
        verdicts,
        judgeUsage,
      });
      conversation = response.conversation;
    }
  } catch (error) {
    const caseError =
      error instanceof CaseError ? error : new CaseError('serving_error', null, String(error));
    return result('error', {
      error: { class: caseError.failureClass, message: caseError.message, turn: caseError.turn },
    });
  }

  return result('passed', grade(turns));
}

// Statut et raisons d'échec d'un cas, à partir de ses tours notés
export function grade(turns: TurnResult[]): Pick<CaseResult, 'status' | 'failures'> {
  const failures = turns.flatMap((t) => [
    ...t.checks
      .filter((c) => !c.passed)
      .map((c) => `T${t.index} contrôle « ${describeCheck(c.check)} » — observé : ${c.observed}`),
    ...t.verdicts
      .filter((v) => !v.met)
      .map((v) => `T${t.index} juge « ${v.criterion} » — ${v.explanation}`),
  ]);
  return { status: failures.length === 0 ? 'passed' : 'failed', failures };
}

export const PRESENTATION_PREFIX = 'Le message présente la prémisse de la carte';

export function presentationCriterion(premise: string, rule: string): string {
  return `${PRESENTATION_PREFIX} « ${premise} ». ${rule}`;
}

async function call<T>(failureClass: FailureClass, turn: number | null, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof CaseError) throw error;
    throw new CaseError(failureClass, turn, error instanceof Error ? error.message : String(error));
  }
}

// Plafond de durée par cas, indépendant de ce qui se passe à l'intérieur
export async function withTimeout(promise: Promise<CaseResult>, seconds: number, fallback: () => CaseResult) {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<CaseResult>((resolve) => {
    timer = setTimeout(() => resolve(fallback()), seconds * 1000);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
