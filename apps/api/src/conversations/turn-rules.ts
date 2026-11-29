import type { ModuleMap, PremiseAuthor, PremiseKind, PremiseStatus } from '@app/shared';
import type { InferenceStatus, IssueType } from '../coherence/detect-issues';
import type { TurnOutput } from './turn-output.schema';

// General rule: the model proposes, the code decides.

export interface RegistryPremise {
  id: string;
  text: string;
  author: PremiseAuthor;
  kind?: PremiseKind | null;
  status: PremiseStatus;
  inference?: InferenceStatus;
  reason: string | null;
  parentId: string | null;
  stepId: string | null;
}

export const FINAL_STATUSES: readonly PremiseStatus[] = [
  'accepted',
  'rejected_justified',
  'rejected_unjustified',
  'suspended',
];

export interface PremiseCreate {
  text: string;
  author: PremiseAuthor;
  kind: PremiseKind;
  status: PremiseStatus;
  reason: string | null;
  parentId: string | null;
  // References proposed by the model, resolved after creation
  dependsOn?: DependencyRef[];
}

export interface DependencyRef {
  ref: string;
  origin: 'stated' | 'inferred';
}

export interface PremiseUpdate {
  id: string;
  status: PremiseStatus;
  reason: string | null;
  retracted: boolean;
}

export interface RejectedProposal {
  rule:
    | 'unknown_id'
    | 'unknown_parent'
    | 'no_return_to_pending'
    | 'accepted_locked'
    | 'retraction_target_not_accepted'
    | 'step_premise_reserved';
  premiseId: string | null;
  detail: string;
}

export interface PremisePlan {
  creates: PremiseCreate[];
  updates: PremiseUpdate[];
  rejected: RejectedProposal[];
}

// Turns the model's proposals into allowed changes on the registry
// reservedTexts: step premises, inserted only by the code
export function planPremiseChanges(
  registry: RegistryPremise[],
  output: TurnOutput,
  reservedTexts: string[] = [],
): PremisePlan {
  const reserved = new Set(reservedTexts.map(normalize));
  const byId = new Map(registry.map((p) => [p.id, p]));
  const plan: PremisePlan = { creates: [], updates: [], rejected: [] };
  const unlockedIds = new Set(
    [output.contradiction?.premiseId, output.retraction?.premiseId].filter(
      (id): id is string => !!id,
    ),
  );

  const retractionTarget = output.retraction ? byId.get(output.retraction.premiseId) : undefined;
  const validRetraction = retractionTarget?.status === 'accepted' ? retractionTarget : undefined;
  if (output.retraction && !validRetraction) {
    plan.rejected.push({
      rule: 'retraction_target_not_accepted',
      premiseId: output.retraction.premiseId,
      detail: `status=${retractionTarget?.status ?? 'unknown'}`,
    });
  }

  for (const proposal of output.premises) {
    if (proposal.id === null) {
      if (reserved.has(normalize(proposal.text))) {
        plan.rejected.push({ rule: 'step_premise_reserved', premiseId: null, detail: proposal.text });
        continue;
      }
      let parentId = proposal.parentId;
      if (parentId !== null && !byId.has(parentId)) {
        plan.rejected.push({ rule: 'unknown_parent', premiseId: null, detail: parentId });
        parentId = null;
      }
      plan.creates.push({
        text: proposal.text,
        author: proposal.author,
        kind: proposal.kind,
        status: proposal.status,
        reason: proposal.reason,
        parentId,
        dependsOn: proposal.dependsOn,
      });
      continue;
    }

    const current = byId.get(proposal.id);
    if (!current) {
      plan.rejected.push({ rule: 'unknown_id', premiseId: proposal.id, detail: proposal.text });
      continue;
    }
    if (current.status === proposal.status && current.reason === proposal.reason) {
      continue;
    }
    if (proposal.status === 'pending' && current.status !== 'pending') {
      plan.rejected.push({
        rule: 'no_return_to_pending',
        premiseId: current.id,
        detail: `${current.status} -> pending`,
      });
      continue;
    }
    if (
      current.status === 'accepted' &&
      proposal.status !== 'accepted' &&
      !unlockedIds.has(current.id)
    ) {
      plan.rejected.push({
        rule: 'accepted_locked',
        premiseId: current.id,
        detail: `accepted -> ${proposal.status}`,
      });
      continue;
    }
    plan.updates.push({
      id: current.id,
      status: proposal.status,
      reason: proposal.reason,
      retracted: validRetraction?.id === current.id && proposal.status !== 'accepted',
    });
  }

  // Withdrawal flagged with no new proposed status: suspension, the most neutral status
  if (validRetraction && !plan.updates.some((u) => u.id === validRetraction.id)) {
    plan.updates.push({
      id: validRetraction.id,
      status: 'suspended',
      reason: output.retraction!.reason,
      retracted: true,
    });
  }

  return plan;
}

function normalize(text: string): string {
  return text.trim().toLowerCase();
}

// Depth in the parentId chain (0 = premise without a parent)
export function depthOf(premiseId: string, registry: RegistryPremise[]): number {
  const byId = new Map(registry.map((p) => [p.id, p]));
  let depth = 0;
  let current = byId.get(premiseId);
  // Bounded by the registry size: guards against a possible cycle
  while (current?.parentId && depth < registry.length) {
    depth++;
    current = byId.get(current.parentId);
  }
  return depth;
}

export function pendingDescendants(rootId: string, registry: RegistryPremise[]): RegistryPremise[] {
  const result: RegistryPremise[] = [];
  const queue = [rootId];
  const seen = new Set<string>(queue);
  while (queue.length > 0) {
    const parentId = queue.shift()!;
    for (const child of registry.filter((p) => p.parentId === parentId)) {
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      if (child.status === 'pending') result.push(child);
      queue.push(child.id);
    }
  }
  return result;
}

export interface StepDecision {
  advanced: boolean;
  // Next step if advanced; null = chain finished
  nextStepId: string | null;
  blocked: boolean;
}

export function decideStep(params: {
  map: ModuleMap;
  currentStepId: string | null;
  registryBefore: RegistryPremise[];
  registryAfter: RegistryPremise[];
  targetPremiseId: string | null;
  contradiction: boolean;
  hiddenPremiseRaised: boolean;
  // A coherence issue was the subject of the turn
  coherenceIssueRaised?: boolean;
}): StepDecision {
  const { map, currentStepId, registryBefore, registryAfter, targetPremiseId } = params;
  const stay: StepDecision = { advanced: false, nextStepId: currentStepId, blocked: false };
  // A contradiction or a hidden premise is the subject of the turn: the step waits
  if (
    currentStepId === null ||
    params.contradiction ||
    params.hiddenPremiseRaised ||
    params.coherenceIssueRaised
  ) {
    return stay;
  }

  const stepPremise = registryAfter.find((p) => p.stepId === currentStepId);
  if (!stepPremise || !FINAL_STATUSES.includes(stepPremise.status)) return stay;

  // Unjustified rejection: advance only on the next turn, if the requested justification did not come
  if (stepPremise.status === 'rejected_unjustified') {
    const before = registryBefore.find((p) => p.id === stepPremise.id);
    if (before?.status !== 'rejected_unjustified') return stay;
  }

  // Inference contested without a reason: same one-turn delay as for an unjustified rejection
  if (stepPremise.inference === 'contested_unjustified') {
    const before = registryBefore.find((p) => p.id === stepPremise.id);
    if (before?.inference !== 'contested_unjustified') return stay;
  }

  const pending = pendingDescendants(stepPremise.id, registryAfter);
  if (pending.length > 0) {
    // Blocked: a sub-premise is waiting, but the conversation has gone elsewhere
    const blocked = !pending.some((p) => p.id === targetPremiseId);
    return { ...stay, blocked };
  }

  const index = map.steps.findIndex((s) => s.id === currentStepId);
  return { advanced: true, nextStepId: map.steps[index + 1]?.id ?? null, blocked: false };
}

// Did the model move on to the next step (target = step id) while the code did not
// advance, or the other way round?
export function detectStepMismatch(params: {
  nextStepId: string | null;
  decision: StepDecision;
  targetPremiseId: string | null;
}): boolean {
  if (params.nextStepId === null) return false;
  const modelMovedOn = params.targetPremiseId === params.nextStepId;
  return modelMovedOn !== params.decision.advanced;
}

// The turn raises a hidden premise: an implicit premise of the person, created as pending
export function raisesHiddenPremise(plan: PremisePlan): boolean {
  return plan.creates.some((c) => c.kind === 'implicit' && c.author === 'user' && c.status === 'pending');
}

export type TurnOutcome =
  | 'contradiction_flagged'
  | IssueType
  | 'hidden_premise_raised'
  | 'step_mismatch'
  | 'chain_finished'
  | 'step_advanced'
  | 'step_blocked'
  | 'premise_updated'
  | 'no_change';

export function computeOutcome(params: {
  contradiction: boolean;
  stepMismatch: boolean;
  decision: StepDecision;
  plan: PremisePlan;
  coherenceSubject?: IssueType | null;
}): TurnOutcome {
  const { contradiction, decision, plan } = params;
  if (contradiction) return 'contradiction_flagged';
  if (params.coherenceSubject) return params.coherenceSubject;
  if (raisesHiddenPremise(plan)) return 'hidden_premise_raised';
  if (params.stepMismatch) return 'step_mismatch';
  if (decision.advanced) return decision.nextStepId === null ? 'chain_finished' : 'step_advanced';
  if (decision.blocked) return 'step_blocked';
  if (plan.creates.length > 0 || plan.updates.length > 0) return 'premise_updated';
  return 'no_change';
}
