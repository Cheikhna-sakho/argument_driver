import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ModuleMapSchema } from '@app/shared';
import { MODULES_DIR } from '../common/constants/paths.const';



function loadJson(file: string): unknown {
  return JSON.parse(readFileSync(resolve(MODULES_DIR, file), 'utf8'));
}

describe('ModuleMapSchema', () => {
  it('validates modules/existence-de-dieu.json', () => {
    const result = ModuleMapSchema.safeParse(loadJson('existence-de-dieu.json'));
    // On failure, prints the Zod errors rather than a bare "false"
    expect(result.error?.issues).toBeUndefined();
    expect(result.data?.id).toBe('existence-de-dieu');
  });

  it('refuses a duplicate identifier', () => {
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

  it('refuses an unknown side', () => {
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

  it('refuses a dependency on a later or unknown step', () => {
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

  it('defaults dependsOn to []', () => {
    const map = { id: 'm', title: 'M', version: 1, steps: [{ id: 's1', premise: 'A', objections: [] }] };
    expect(ModuleMapSchema.parse(map).steps[0].dependsOn).toEqual([]);
  });

  it('defaults example to false', () => {
    const map = { id: 'm', title: 'M', version: 1, steps: [{ id: 's1', premise: 'A', objections: [] }] };
    expect(ModuleMapSchema.parse(map).steps[0].example).toBe(false);
  });
});
