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
  // Message de la personne dont un lien « dit » a été enregistré : connecteurs qui l'ont prouvé
  linkConnectors: string[];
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
// Élément de « ce qui a été soulevé en chemin » : texte fixe rempli par le code
export interface RaisedItemDto {
  kind: 'hidden_premise' | 'contradiction' | 'coherence_issue' | 'contested_inference' | 'axioms';
  title: string;
  text: string;
  badge: string;
  tone: 'ok' | 'warn' | 'info';
}

export interface CoherenceReportDto {
  // Bilan provisoire tant que la chaîne n'est pas terminée
  provisional: boolean;
  // Aucune incohérence ouverte ni maintenue sciemment
  coherent: boolean;
  // « Ce qui en découle » : phrases fixes remplies à partir du graphe, et une mise en garde
  consequences: { sentences: string[]; note: string | null };
  // Prémisses acceptées sans base confirmée : points de départ non démontrés
  axioms: string[];
  raised: RaisedItemDto[];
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

// État d'une étape de la carte, calculé par le code
export interface StepStateDto {
  id: string;
  index: number;
  premise: string;
  dependsOn: string[];
  state: 'done' | 'current' | 'upcoming';
  // Statut de la prémisse de l'étape si elle est déjà au registre
  status: PremiseStatus | null;
  // Bases (étapes) rejetées ou suspendues qui empêchent de la déduire
  blockedBy: { stepId: string; status: 'rejected_justified' | 'rejected_unjustified' | 'suspended' }[];
}

export interface ModuleSummaryDto {
  id: string;
  title: string;
  steps: number;
  objections: number;
}

// Résumé du dernier run d'evals complet, lu depuis evals/results/<run>/summary.json
export interface EvalReferenceDto {
  label: string;
  date: string;
  promptVersion: string;
  bySide: Record<'theist' | 'atheist' | 'neutral', { passed: number; total: number }>;
}

export interface ConversationDto {
  id: string;
  moduleId: string;
  title: string;
  steps: StepStateDto[];
  // null = chaîne terminée
  currentStep: CurrentStepDto | null;
  messages: MessageDto[];
  premises: PremiseDto[];
  coherenceIssues: CoherenceIssueDto[];
  // Calculé par le code ; provisoire tant que la chaîne n'est pas terminée
  report: CoherenceReportDto;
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
