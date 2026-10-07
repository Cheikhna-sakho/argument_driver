import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ModuleMapSchema } from '@app/shared';

const MODULES_DIR = resolve(__dirname, '../../../../modules');

function loadJson(file: string): unknown {
  return JSON.parse(readFileSync(resolve(MODULES_DIR, file), 'utf8'));
}

describe('ModuleMapSchema', () => {
  it('valide modules/existence-de-dieu.json', () => {
    const result = ModuleMapSchema.safeParse(loadJson('existence-de-dieu.json'));
    // En cas d'échec, affiche les erreurs Zod plutôt qu'un simple "false"
    expect(result.error?.issues).toBeUndefined();
    expect(result.data?.id).toBe('existence-de-dieu');
  });

  it('refuse un identifiant en double', () => {
    const map = {
      id: 'm',
      title: 'M',
      version: 1,
      steps: [
        { id: 's1', premise: 'A', objections: [{ id: 's1', side: 'neutral', text: 'x' }] },
      ],
    };
    const result = ModuleMapSchema.safeParse(map);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toMatch(/s1/);
  });

  it('refuse un camp inconnu', () => {
    const map = {
      id: 'm',
      title: 'M',
      version: 1,
      steps: [
        { id: 's1', premise: 'A', objections: [{ id: 'o1', side: 'agnostic', text: 'x' }] },
      ],
    };
    expect(ModuleMapSchema.safeParse(map).success).toBe(false);
  });

  it('refuse une dépendance vers une étape postérieure ou inconnue', () => {
    const map = {
      id: 'm',
      title: 'M',
      version: 1,
      steps: [
        { id: 's1', premise: 'A', objections: [], dependsOn: ['s2'] },
        { id: 's2', premise: 'B', objections: [], dependsOn: ['x'] },
      ],
    };
    const result = ModuleMapSchema.safeParse(map);
    expect(result.error?.issues.map((i) => i.message)).toEqual([
      "s1 dépend de s2, qui n'est pas une étape antérieure",
      "s2 dépend de x, qui n'est pas une étape antérieure",
    ]);
  });

  it('met dependsOn à [] par défaut', () => {
    const map = { id: 'm', title: 'M', version: 1, steps: [{ id: 's1', premise: 'A', objections: [] }] };
    expect(ModuleMapSchema.parse(map).steps[0].dependsOn).toEqual([]);
  });

  it('met example à false par défaut', () => {
    const map = { id: 'm', title: 'M', version: 1, steps: [{ id: 's1', premise: 'A', objections: [] }] };
    expect(ModuleMapSchema.parse(map).steps[0].example).toBe(false);
  });
});
