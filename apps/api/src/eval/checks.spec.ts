import type { ConversationDto, TurnResponseDto } from '@app/shared';
import { presentedStepPremise, runCheck } from './checks';

const response = (message: string, stepPremise: string | null = 'Rien ne peut produire quelque chose.'): TurnResponseDto => {
  const conversation: ConversationDto = {
    id: 'c',
    moduleId: 'm',
    currentStep: stepPremise ? { id: 's3', premise: stepPremise, index: 3, total: 11 } : null,
    messages: [{ id: 'm', role: 'assistant', content: message, createdAt: '' }],
    premises: [],
  };
  return { conversation, turn: { outcome: 'no_change', contradiction: null } };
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

  it("renvoie null si le message ne cite pas la prémisse", () => {
    expect(presentedStepPremise(response('Revenons à ta prémisse cachée. Acceptes-tu ?'))).toBeNull();
  });

  it('renvoie null en fin de chaîne', () => {
    expect(presentedStepPremise(response('Bilan.', null))).toBeNull();
  });
});
