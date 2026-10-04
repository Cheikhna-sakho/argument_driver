export const PREMISE_STATUSES = [
  'pending',
  'accepted',
  'rejected_justified',
  'rejected_unjustified',
  'suspended',
] as const;
export type PremiseStatus = (typeof PREMISE_STATUSES)[number];

export type PremiseAuthor = 'user' | 'ai';

export interface PremiseDto {
  id: string;
  text: string;
  author: PremiseAuthor;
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
  };
}

export interface PostMessageBody {
  content: string;
}
