import type { ModuleMap, PremiseDto } from '@app/shared';
import { stepStates } from './step-states';

const map: ModuleMap = {
  id: 'm',
  title: 'M',
  version: 1,
  steps: [
    { id: 's1', premise: 'A', dependsOn: [], objections: [], example: false },
    { id: 's2', premise: 'B', dependsOn: [], objections: [], example: false },
    { id: 's3', premise: 'C', dependsOn: ['s1', 's2'], objections: [], example: false },
  ],
};
const premise = (stepId: string, status: PremiseDto['status']): PremiseDto => ({
  id: stepId,
  text: stepId,
  author: 'ai',
  kind: null,
  status,
  reason: null,
  parentId: null,
  stepId,
  retracted: false,
  dependsOn: [],
  inference: 'unchallenged',
  inferenceReason: null,
  createdAt: '',
});

describe('stepStates', () => {
  it('distinguishes done, current and upcoming steps', () => {
    const states = stepStates(map, 's2', [premise('s1', 'accepted'), premise('s2', 'pending')]);
    expect(states.map((s) => s.state)).toEqual(['done', 'current', 'upcoming']);
    expect(states[2].status).toBeNull();
  });

  it('reports that an upcoming step is blocked by a rejected or suspended base', () => {
    const states = stepStates(map, 's3', [premise('s1', 'rejected_justified'), premise('s2', 'suspended')]);
    expect(states[2].blockedBy).toEqual([
      { stepId: 's1', status: 'rejected_justified' },
      { stepId: 's2', status: 'suspended' },
    ]);
  });

  it('marks every step as done at the end of the chain', () => {
    expect(stepStates(map, null, []).every((s) => s.state === 'done')).toBe(true);
  });
});
