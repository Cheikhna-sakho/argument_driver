import type { ConversationDto, TurnResponseDto } from '@app/shared';
import { presentedStepPremise, runCheck } from './checks';

const response = (
  message: string,
  stepPremise: string | null = 'Rien ne peut produire quelque chose.',
  targeted = true,
): TurnResponseDto => {
  const conversation: ConversationDto = {
    id: 'c',
    moduleId: 'm',
    currentStep: stepPremise ? { id: 's3', premise: stepPremise, index: 3, total: 11 } : null,
    messages: [{ id: 'm', role: 'assistant', content: message, createdAt: '', linkConnectors: [] }],
    premises: stepPremise
      ? [{ id: 'sp', text: stepPremise, author: 'ai', kind: null, status: 'pending', reason: null, parentId: null, stepId: 's3', retracted: false, dependsOn: [], inference: 'unchallenged', inferenceReason: null, createdAt: '' }]
      : [],
    coherenceIssues: [],
    report: { provisional: true, coherent: true, consequences: { sentences: [], note: null }, axioms: [], raised: [], accepted: [], rejectedJustified: [], rejectedUnjustified: [], suspended: [], retracted: [], contestedInferences: [], acknowledgedIssues: [], resolvedIssues: [], openIssues: [] },
    title: 'M',
    steps: [],
  };
  const target = targeted && stepPremise ? 'sp' : 'other';
  return { conversation, turn: { outcome: 'no_change', contradiction: null, targetPremiseId: target } };
};

const single = (message: string) =>
  runCheck({ type: 'singleQuestion' }, response('').conversation, response(message)).passed;

describe('singleQuestion', () => {
  it('passes with a single question, at the end of the message', () => {
    expect(single('C’est noté. Acceptes-tu cette prémisse, la rejettes-tu, ou suspends-tu ton jugement ?')).toBe(true);
  });

  it('ignores a « ? » quoted between guillemets', () => {
    expect(single('La question « Dieu existe-t-il ? » reste ouverte. Acceptes-tu cette prémisse ?')).toBe(true);
  });

  it('fails with a question in the body of the message', () => {
    expect(single('Est-ce clair ? Acceptes-tu cette prémisse ?')).toBe(false);
  });

  it('fails if the message does not end with the question', () => {
    expect(single('Acceptes-tu cette prémisse ? Prends ton temps.')).toBe(false);
  });

  it('fails without a question', () => {
    expect(single('C’est noté.')).toBe(false);
  });
});

describe('presentedStepPremise', () => {
  it('detects the current step premise quoted in the message', () => {
    expect(presentedStepPremise(response('Étape suivante : « rien ne peut produire  quelque chose ». Acceptes-tu ?'))).toBe(
      'Rien ne peut produire quelque chose.',
    );
  });

  it('returns null if the final question targets another premise (mere mention)', () => {
    expect(presentedStepPremise(response('On y viendra : « Rien ne peut produire quelque chose. » Acceptes-tu ta prémisse cachée ?', undefined, false))).toBeNull();
  });

  it('returns null if the premise is already settled (recalled to ask for a reason)', () => {
    const rejected = response('Tu rejettes « Rien ne peut produire quelque chose. » Pour quelle raison ?');
    rejected.conversation.premises[0].status = 'rejected_unjustified';
    expect(presentedStepPremise(rejected)).toBeNull();
  });

  it('returns null if the message does not quote the premise', () => {
    expect(presentedStepPremise(response('Revenons à ta prémisse cachée. Acceptes-tu ?'))).toBeNull();
  });

  it('returns null at the end of the chain', () => {
    expect(presentedStepPremise(response('Bilan.', null))).toBeNull();
  });
});

describe('coherenceIssue / outcome', () => {
  it('detects a coherence issue of the expected type, whatever its status', () => {
    const r = response('Acceptes-tu ?');
    r.conversation.coherenceIssues = [
      { key: 'k', type: 'dependency_cycle', premiseIds: [], status: 'resolved', raisedCount: 1 },
    ];
    expect(runCheck({ type: 'coherenceIssue', issueType: 'dependency_cycle' }, r.conversation, r).passed).toBe(true);
    expect(runCheck({ type: 'coherenceIssue', issueType: 'broken_dependency' }, r.conversation, r).passed).toBe(false);
  });

  it('compares the outcome of the turn', () => {
    const r = response('Acceptes-tu ?');
    expect(runCheck({ type: 'outcome', outcome: 'no_change' }, r.conversation, r).passed).toBe(true);
    expect(runCheck({ type: 'outcome', outcome: 'dependency_cycle' }, r.conversation, r).observed).toBe('no_change');
  });
});

describe('proposedDependency', () => {
  it('passes only if a link is awaiting confirmation', () => {
    const r = response('Confirmes-tu ce lien ?');
    expect(runCheck({ type: 'proposedDependency' }, r.conversation, r).passed).toBe(false);
    r.conversation.premises[0].dependsOn = [{ baseId: 'x', status: 'proposed' }];
    expect(runCheck({ type: 'proposedDependency' }, r.conversation, r).passed).toBe(true);
  });
});
