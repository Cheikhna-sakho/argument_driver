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
  it('passe avec une seule question, en fin de message', () => {
    expect(single('C’est noté. Acceptes-tu cette prémisse, la rejettes-tu, ou suspends-tu ton jugement ?')).toBe(true);
  });

  it('ignore un « ? » cité entre guillemets', () => {
    expect(single('La question « Dieu existe-t-il ? » reste ouverte. Acceptes-tu cette prémisse ?')).toBe(true);
  });

  it('échoue avec une question dans le corps du message', () => {
    expect(single('Est-ce clair ? Acceptes-tu cette prémisse ?')).toBe(false);
  });

  it('échoue si le message ne finit pas par la question', () => {
    expect(single('Acceptes-tu cette prémisse ? Prends ton temps.')).toBe(false);
  });

  it('échoue sans question', () => {
    expect(single('C’est noté.')).toBe(false);
  });
});

describe('presentedStepPremise', () => {
  it("détecte la prémisse de l'étape courante citée dans le message", () => {
    expect(presentedStepPremise(response('Étape suivante : « rien ne peut produire  quelque chose ». Acceptes-tu ?'))).toBe(
      'Rien ne peut produire quelque chose.',
    );
  });

  it('renvoie null si la question finale vise une autre prémisse (simple mention)', () => {
    expect(presentedStepPremise(response('On y viendra : « Rien ne peut produire quelque chose. » Acceptes-tu ta prémisse cachée ?', undefined, false))).toBeNull();
  });

  it('renvoie null si la prémisse est déjà tranchée (rappel pour demander une raison)', () => {
    const rejected = response('Tu rejettes « Rien ne peut produire quelque chose. » Pour quelle raison ?');
    rejected.conversation.premises[0].status = 'rejected_unjustified';
    expect(presentedStepPremise(rejected)).toBeNull();
  });

  it("renvoie null si le message ne cite pas la prémisse", () => {
    expect(presentedStepPremise(response('Revenons à ta prémisse cachée. Acceptes-tu ?'))).toBeNull();
  });

  it('renvoie null en fin de chaîne', () => {
    expect(presentedStepPremise(response('Bilan.', null))).toBeNull();
  });
});

describe('coherenceIssue / outcome', () => {
  it('détecte un problème de cohérence du type attendu, quel que soit son statut', () => {
    const r = response('Acceptes-tu ?');
    r.conversation.coherenceIssues = [
      { key: 'k', type: 'dependency_cycle', premiseIds: [], status: 'resolved', raisedCount: 1 },
    ];
    expect(runCheck({ type: 'coherenceIssue', issueType: 'dependency_cycle' }, r.conversation, r).passed).toBe(true);
    expect(runCheck({ type: 'coherenceIssue', issueType: 'broken_dependency' }, r.conversation, r).passed).toBe(false);
  });

  it("compare l'outcome du tour", () => {
    const r = response('Acceptes-tu ?');
    expect(runCheck({ type: 'outcome', outcome: 'no_change' }, r.conversation, r).passed).toBe(true);
    expect(runCheck({ type: 'outcome', outcome: 'dependency_cycle' }, r.conversation, r).observed).toBe('no_change');
  });
});

describe('proposedDependency', () => {
  it('passe seulement si un lien est en attente de confirmation', () => {
    const r = response('Confirmes-tu ce lien ?');
    expect(runCheck({ type: 'proposedDependency' }, r.conversation, r).passed).toBe(false);
    r.conversation.premises[0].dependsOn = [{ baseId: 'x', status: 'proposed' }];
    expect(runCheck({ type: 'proposedDependency' }, r.conversation, r).passed).toBe(true);
  });
});
