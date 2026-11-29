import type { DependencyEdge, DetectedIssue, InferenceStatus, IssueType } from './detect-issues';

// Code rules on the model's coherence-related proposals. The model proposes, the code
// decides: edges, contesting the inference, knowingly maintained inconsistencies.

export interface CoherenceRegistryPremise {
  id: string;
  stepId: string | null;
  inference: InferenceStatus;
  author?: 'user' | 'ai';
  text?: string;
}

export interface RejectedCoherenceProposal {
  rule:
    | 'step_dependencies_fixed'
    | 'unknown_base'
    | 'decision_not_applicable'
    | 'no_return_to_unchallenged'
    | 'inference_downgrade'
    | 'inference_without_bases'
    | 'acknowledgement_not_raised'
    | 'stated_without_connector'
    | 'stated_on_ai_premise';
  detail: string;
}

const sameText = (a: string, b: string) => {
  const n = (t: string) => t.trim().toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').replace(/\.$/, '');
  return n(a) === n(b);
};

// A registry id, a step id (e.g. "s3") that designates that step's premise, or the exact
// text of a premise (for a premise created in the same turn, which has no id yet).
// No approximate matching: identical text, ignoring case, spaces and the period.
export function resolveRef(ref: string, registry: CoherenceRegistryPremise[]): string | null {
  return (
    registry.find((p) => p.id === ref)?.id ??
    registry.find((p) => p.stepId === ref)?.id ??
    registry.find((p) => p.text !== undefined && sameText(p.text, ref))?.id ??
    null
  );
}

export interface DependencyPlan {
  // Link stated by the person and verified: "confirmed"; otherwise "proposed", to be confirmed
  creates: { premiseId: string; baseId: string; status: 'proposed' | 'confirmed' }[];
  decisions: { premiseId: string; baseId: string; status: 'confirmed' | 'rejected' }[];
  rejected: RejectedCoherenceProposal[];
}

export function planDependencyChanges(params: {
  registry: CoherenceRegistryPremise[];
  edges: DependencyEdge[];
  proposals: { premiseId: string; refs: { ref: string; origin: 'stated' | 'inferred' }[] }[];
  decisions: { premiseId: string; baseId: string; decision: 'confirmed' | 'rejected' }[];
  // The person's message contains a premise or conclusion connector used as such
  statedAllowed: boolean;
}): DependencyPlan {
  const { registry, edges } = params;
  const plan: DependencyPlan = { creates: [], decisions: [], rejected: [] };
  const byId = new Map(registry.map((p) => [p.id, p]));
  const exists = (premiseId: string, baseId: string) =>
    edges.some((e) => e.premiseId === premiseId && e.baseId === baseId) ||
    plan.creates.some((e) => e.premiseId === premiseId && e.baseId === baseId);

  for (const { premiseId, refs } of params.proposals) {
    if (refs.length === 0) continue;
    // Dependencies of map premises come from the map
    if (byId.get(premiseId)?.stepId) {
      plan.rejected.push({
        rule: 'step_dependencies_fixed',
        detail: `${premiseId} <- ${refs.map((r) => r.ref).join(',')}`,
      });
      continue;
    }
    for (const { ref, origin } of refs) {
      const baseId = resolveRef(ref, registry);
      if (!baseId) {
        plan.rejected.push({ rule: 'unknown_base', detail: ref });
        continue;
      }
      // Add only: an existing edge (even refused) is neither duplicated nor reactivated
      if (exists(premiseId, baseId)) continue;
      let status: 'proposed' | 'confirmed' = 'proposed';
      if (origin === 'stated') {
        // The model says "link stated by the person": the code verifies it before recording it
        if (byId.get(premiseId)?.author === 'ai') {
          plan.rejected.push({ rule: 'stated_on_ai_premise', detail: `${premiseId} <- ${baseId}` });
        } else if (!params.statedAllowed) {
          plan.rejected.push({ rule: 'stated_without_connector', detail: `${premiseId} <- ${baseId}` });
        } else {
          status = 'confirmed';
        }
      }
      plan.creates.push({ premiseId, baseId, status });
    }
  }

  for (const d of params.decisions) {
    const premiseId = resolveRef(d.premiseId, registry);
    const baseId = resolveRef(d.baseId, registry);
    const edge = edges.find((e) => e.premiseId === premiseId && e.baseId === baseId);
    if (!edge || edge.status !== 'proposed') {
      plan.rejected.push({
        rule: 'decision_not_applicable',
        detail: `${d.premiseId} <- ${d.baseId} (${edge?.status ?? 'absente'})`,
      });
      continue;
    }
    plan.decisions.push({ premiseId: edge.premiseId, baseId: edge.baseId, status: d.decision });
  }
  return plan;
}

export interface InferenceUpdate {
  id: string;
  inference: InferenceStatus;
  inferenceReason: string | null;
}

// Contesting the inference follows the rejection rules: possibly without a reason first, then a reason,
// never back to "not contested". At least one confirmed base is required.
export function planInferenceChanges(params: {
  registry: CoherenceRegistryPremise[];
  edges: DependencyEdge[];
  proposals: { id: string; inference: InferenceStatus; inferenceReason: string | null }[];
}): { updates: InferenceUpdate[]; rejected: RejectedCoherenceProposal[] } {
  const byId = new Map(params.registry.map((p) => [p.id, p]));
  const updates: InferenceUpdate[] = [];
  const rejected: RejectedCoherenceProposal[] = [];
  for (const proposal of params.proposals) {
    const current = byId.get(proposal.id);
    if (!current || current.inference === proposal.inference) continue;
    if (proposal.inference === 'unchallenged') {
      rejected.push({ rule: 'no_return_to_unchallenged', detail: proposal.id });
      continue;
    }
    if (current.inference === 'contested_justified' && proposal.inference === 'contested_unjustified') {
      rejected.push({ rule: 'inference_downgrade', detail: proposal.id });
      continue;
    }
    const hasBases = params.edges.some((e) => e.premiseId === proposal.id && e.status === 'confirmed');
    if (!hasBases) {
      rejected.push({ rule: 'inference_without_bases', detail: proposal.id });
      continue;
    }
    updates.push({ id: proposal.id, inference: proposal.inference, inferenceReason: proposal.inferenceReason });
  }
  return { updates, rejected };
}

export interface IssueRow {
  key: string;
  type: string;
  status: 'open' | 'acknowledged' | 'resolved';
  raisedCount: number;
}

// An inconsistency can only be knowingly maintained if it was already raised in an earlier
// turn: the person cannot maintain what they have never seen
export function validateAcknowledgements(
  keys: string[],
  rows: IssueRow[],
): { accepted: string[]; rejected: RejectedCoherenceProposal[] } {
  const accepted: string[] = [];
  const rejected: RejectedCoherenceProposal[] = [];
  for (const key of new Set(keys)) {
    const row = rows.find((r) => r.key === key);
    if (row && row.status === 'open' && row.raisedCount >= 1) accepted.push(key);
    else rejected.push({ rule: 'acknowledgement_not_raised', detail: key });
  }
  return { accepted, rejected };
}

// Issues to inject into <etat>: the detected ones, minus knowingly maintained inconsistencies
export function openIssues(detected: DetectedIssue[], rows: IssueRow[]): DetectedIssue[] {
  const acknowledged = new Set(rows.filter((r) => r.status === 'acknowledged').map((r) => r.key));
  return detected.filter((i) => !acknowledged.has(i.key));
}

export interface IssueReconciliation {
  create: DetectedIssue[];
  reopen: string[];
  refresh: DetectedIssue[];
  resolve: string[];
  acknowledge: string[];
  // Issue that was the subject of the turn: its counter goes up
  raised: string | null;
}

// Updates the issue memory after the turn, from the recomputed issues
export function reconcileIssues(params: {
  rows: IssueRow[];
  detected: DetectedIssue[];
  acknowledged: string[];
  subjectKey: string | null;
}): IssueReconciliation {
  const { rows, detected } = params;
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const detectedKeys = new Set(detected.map((d) => d.key));
  const plan: IssueReconciliation = {
    create: [],
    reopen: [],
    refresh: [],
    resolve: [],
    acknowledge: [],
    raised: params.subjectKey,
  };
  for (const issue of detected) {
    const row = byKey.get(issue.key);
    if (!row) plan.create.push(issue);
    else if (row.status === 'resolved') plan.reopen.push(issue.key);
    else plan.refresh.push(issue);
  }
  for (const row of rows) {
    if (row.status !== 'resolved' && !detectedKeys.has(row.key)) plan.resolve.push(row.key);
  }
  plan.acknowledge = params.acknowledged.filter((k) => detectedKeys.has(k));
  return plan;
}

export const ISSUE_DESCRIPTIONS: Record<IssueType, string> = {
  dependency_cycle: 'Raisonnement circulaire : ces prémisses dépendent les unes des autres.',
  broken_dependency: "Conclusion acceptée alors qu'une de ses bases est rejetée.",
  rejected_conclusion:
    'Conclusion rejetée alors que toutes ses bases sont acceptées, sans que la déduction soit contestée.',
  unpropagated_suspension: 'Une base est suspendue, mais la conclusion est tranchée (acceptée ou rejetée).',
};
