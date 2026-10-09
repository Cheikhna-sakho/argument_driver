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

export type InferenceStatus = 'unchallenged' | 'contested_justified' | 'contested_unjustified';
export type DependencyStatus = 'proposed' | 'confirmed' | 'rejected';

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
  // Bases de cette prémisse ; seules les arêtes confirmées comptent pour la cohérence
  dependsOn: { baseId: string; status: DependencyStatus }[];
  inference: InferenceStatus;
  inferenceReason: string | null;
  createdAt: string;
}

export interface CoherenceIssueDto {
  key: string;
  type: 'dependency_cycle' | 'broken_dependency' | 'rejected_conclusion' | 'unpropagated_suspension';
  premiseIds: string[];
  status: 'open' | 'acknowledged' | 'resolved';
  raisedCount: number;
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

// Bilan de cohérence, calculé par le code en fin de chaîne. Cohérent ne veut pas dire vrai :
// il dit si les positions tiennent ensemble, pas si elles sont vraies.
export interface CoherenceReportDto {
  accepted: string[];
  rejectedJustified: string[];
  rejectedUnjustified: string[];
  suspended: string[];
  retracted: string[];
  contestedInferences: { premiseId: string; justified: boolean; reason: string | null }[];
  // Incohérences que la personne maintient sciemment
  acknowledgedIssues: CoherenceIssueDto[];
  resolvedIssues: CoherenceIssueDto[];
  openIssues: CoherenceIssueDto[];
}

export interface ConversationDto {
  id: string;
  moduleId: string;
  // null = chaîne terminée
  currentStep: CurrentStepDto | null;
  messages: MessageDto[];
  premises: PremiseDto[];
  coherenceIssues: CoherenceIssueDto[];
  // Présent seulement quand la chaîne est terminée
  report: CoherenceReportDto | null;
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
