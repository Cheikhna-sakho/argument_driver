export const PREMISE_STATUSES = [
  'pending',
  'accepted',
  'rejected_justified',
  'rejected_unjustified',
  'suspended',
] as const;
export type PremiseStatus = (typeof PREMISE_STATUSES)[number];

export type PremiseAuthor = 'user' | 'ai';

// stated : dite par la personne ; implicit : prémisse cachée relevée par l'IA ; factual : affirmation de fait
export const PREMISE_KINDS = ['stated', 'implicit', 'factual'] as const;
export type PremiseKind = (typeof PREMISE_KINDS)[number];

export interface PremiseDto {
  id: string;
  text: string;
  author: PremiseAuthor;
  // null pour une prémisse issue de la carte du module
  kind: PremiseKind | null;
  status: PremiseStatus;
  reason: string | null;
  parentId: string | null;
  stepId: string | null;
  retracted: boolean;
  createdAt: string;
}

export interface MessageDto {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface CurrentStepDto {
  id: string;
  premise: string;
  // Position dans la chaîne, à partir de 1
  index: number;
  total: number;
}

export interface ConversationDto {
  id: string;
  moduleId: string;
  // null = chaîne terminée
  currentStep: CurrentStepDto | null;
  messages: MessageDto[];
  premises: PremiseDto[];
}

export interface TurnResponseDto {
  conversation: ConversationDto;
  turn: {
    outcome: string;
    contradiction: { premiseId: string; explanation: string } | null;
    // Prémisse visée par la question finale, résolue par le code (null si introuvable)
    targetPremiseId: string | null;
  };
}

export interface PostMessageBody {
  content: string;
}
