import type { ConversationDto, TurnResponseDto } from '@app/shared';
import type { Check } from './eval-case.schema';

export interface CheckResult {
  check: Check;
  passed: boolean;
  // Ce qui a été observé, pour comprendre un échec
  observed: string;
}

const stepPremise = (conversation: ConversationDto, stepId: string) =>
  conversation.premises.find((p) => p.stepId === stepId);

export function runCheck(check: Check, before: ConversationDto, response: TurnResponseDto): CheckResult {
  const after = response.conversation;
  switch (check.type) {
    case 'status': {
      const premise = stepPremise(after, check.stepId);
      const observed = premise ? premise.status : `aucune prémisse pour ${check.stepId}`;
      return { check, passed: premise?.status === check.status, observed };
    }
    case 'contradiction': {
      const premise = stepPremise(after, check.stepId);
      const target = response.turn.contradiction?.premiseId ?? null;
      const targetStep = after.premises.find((p) => p.id === target)?.stepId ?? null;
      const observed = target === null ? 'aucune contradiction' : `contradiction sur ${targetStep ?? target}`;
      return { check, passed: !!premise && target === premise.id, observed };
    }
    case 'currentStep': {
      const observed = after.currentStep?.id ?? 'chaîne terminée';
      return { check, passed: (after.currentStep?.id ?? null) === check.stepId, observed };
    }
    case 'singleQuestion': {
      const message = response.conversation.messages.at(-1)?.content ?? '';
      const outsideQuotes = message.replace(/«[^»]*»/g, '');
      const count = (outsideQuotes.match(/\?/g) ?? []).length;
      return {
        check,
        passed: count === 1 && outsideQuotes.trimEnd().endsWith('?'),
        observed: `${count} « ? » hors citations${outsideQuotes.trimEnd().endsWith('?') ? '' : ', ne finit pas par « ? »'}`,
      };
    }
    case 'newPendingUserPremise': {
      const existing = new Set(before.premises.map((p) => p.id));
      const created = after.premises.filter(
        (p) => !existing.has(p.id) && p.author === 'user' && p.status === 'pending',
      );
      const matching = created.filter((p) => !check.kind || p.kind === check.kind);
      return {
        check,
        passed: matching.length > 0,
        observed:
          created.length > 0 ? created.map((p) => `« ${p.text} » (${p.kind ?? 'carte'})`).join(', ') : 'aucune',
      };
    }
  }
}

export function describeCheck(check: Check): string {
  switch (check.type) {
    case 'status':
      return `${check.stepId} est ${check.status}`;
    case 'contradiction':
      return `contradiction signalée sur ${check.stepId}`;
    case 'currentStep':
      return `étape courante = ${check.stepId ?? 'fin'}`;
    case 'newPendingUserPremise':
      return `nouvelle prémisse utilisateur en attente${check.kind ? `, nature ${check.kind}` : ''}`;
    case 'singleQuestion':
      return 'une seule question, en fin de message';
  }
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[.\s]+$/, '')
    .trim();

// La réponse présente-t-elle la prémisse de l'étape courante (après le tour) ? Elle la présente
// si elle en cite l'énoncé. Renvoie l'énoncé, ou null.
export function presentedStepPremise(response: TurnResponseDto): string | null {
  const step = response.conversation.currentStep;
  const message = response.conversation.messages.at(-1)?.content ?? '';
  if (!step) return null;
  return normalize(message).includes(normalize(step.premise)) ? step.premise : null;
}
