export const PREMISE_STATUSES = [
  'pending',
  'accepted',
  'rejected_justified',
  'rejected_unjustified',
  'suspended',
] as const;
export type PremiseStatus = (typeof PREMISE_STATUSES)[number];

export type PremiseAuthor = 'user' | 'ai';

// stated: said by the person; implicit: hidden premise raised by the AI; factual: statement of fact
export const PREMISE_KINDS = ['stated', 'implicit', 'factual'] as const;
export type PremiseKind = (typeof PREMISE_KINDS)[number];

export type InferenceStatus = 'unchallenged' | 'contested_justified' | 'contested_unjustified';
export type DependencyStatus = 'proposed' | 'confirmed' | 'rejected';

export interface PremiseDto {
  id: string;
  text: string;
  author: PremiseAuthor;
  // null for a premise that comes from the module map
  kind: PremiseKind | null;
  status: PremiseStatus;
  reason: string | null;
  parentId: string | null;
  stepId: string | null;
  retracted: boolean;
  // Bases of this premise; only confirmed edges count for coherence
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
  // Person's message for which a "stated" link was recorded: the connectors that proved it
  linkConnectors: string[];
}

export interface CurrentStepDto {
  id: string;
  premise: string;
  // Position in the chain, starting at 1
  index: number;
  total: number;
}

// Coherence report, computed by the code at the end of the chain. Coherent does not mean true:
// it says whether the positions hold together, not whether they are true.
// Item of « ce qui a été soulevé en chemin »: fixed text filled in by the code
export interface RaisedItemDto {
  kind: 'hidden_premise' | 'contradiction' | 'coherence_issue' | 'contested_inference' | 'axioms';
  title: string;
  text: string;
  badge: string;
  tone: 'ok' | 'warn' | 'info';
}

export interface CoherenceReportDto {
  // Provisional report while the chain is not finished
  provisional: boolean;
  // No open or knowingly maintained inconsistency
  coherent: boolean;
  // « Ce qui en découle »: fixed sentences filled in from the graph, plus a warning
  consequences: { sentences: string[]; note: string | null };
  // Premises accepted without a confirmed base: undemonstrated starting points
  axioms: string[];
  raised: RaisedItemDto[];
  accepted: string[];
  rejectedJustified: string[];
  rejectedUnjustified: string[];
  suspended: string[];
  retracted: string[];
  contestedInferences: { premiseId: string; justified: boolean; reason: string | null }[];
  // Inconsistencies the person knowingly maintains
  acknowledgedIssues: CoherenceIssueDto[];
  resolvedIssues: CoherenceIssueDto[];
  openIssues: CoherenceIssueDto[];
}

// State of a map step, computed by the code
export interface StepStateDto {
  id: string;
  index: number;
  premise: string;
  dependsOn: string[];
  state: 'done' | 'current' | 'upcoming';
  // Status of the step premise if it is already in the registry
  status: PremiseStatus | null;
  // Bases (steps) rejected or suspended that prevent deducing it
  blockedBy: { stepId: string; status: 'rejected_justified' | 'rejected_unjustified' | 'suspended' }[];
}

export interface ModuleSummaryDto {
  id: string;
  title: string;
  steps: number;
  objections: number;
}

// Summary of the last complete eval run, read from evals/results/<run>/summary.json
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
  // null = chain finished
  currentStep: CurrentStepDto | null;
  messages: MessageDto[];
  premises: PremiseDto[];
  coherenceIssues: CoherenceIssueDto[];
  // Computed by the code; provisional while the chain is not finished
  report: CoherenceReportDto;
}

export interface TurnResponseDto {
  conversation: ConversationDto;
  turn: {
    outcome: string;
    contradiction: { premiseId: string; explanation: string } | null;
    // Premise targeted by the final question, resolved by the code (null if not found)
    targetPremiseId: string | null;
  };
}

// Longest message a person can send, in characters: checked by the API, enforced by the composer
export const MESSAGE_MAX_LENGTH = 4000;

export interface PostMessageBody {
  content: string;
}
