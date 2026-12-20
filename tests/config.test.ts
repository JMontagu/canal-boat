import { describe, expect, it } from 'vitest';
import { ConfigStore, DEFAULT_CONFIG, mergeConfig, cloneConfig } from '../src/core/config';

function memStorage(
  initial?: string,
): Pick<Storage, 'getItem' | 'setItem'> & { data: Record<string, string> } {
  const data: Record<string, string> = initial ? { [ConfigStore.KEY]: initial } : {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

describe('config', () => {
  it('merges known keys of the right type and ignores the rest', () => {
    const c = cloneConfig(DEFAULT_CONFIG);
    mergeConfig(c, { canal: { width: 4, depth: 'deep', bogus: 1 }, nope: { a: 1 } });
    expect(c.canal.width).toBe(4);
    expect(c.canal.depth).toBe(DEFAULT_CONFIG.canal.depth);
    expect((c.canal as unknown as Record<string, unknown>).bogus).toBeUndefined();
  });

  it('persists changes and loads them again', () => {
    const s = memStorage();
    const a = new ConfigStore(s);
    a.set('canal', 'width', 5);
    const b = new ConfigStore(s);
    expect(b.value.canal.width).toBe(5);
  });

  it('notifies listeners and ignores values of the wrong type', () => {
    const a = new ConfigStore(null);
    let calls = 0;
    a.onChange(() => calls++);
    a.set('water', 'frontSpeed', 9);
    a.set('water', 'frontSpeed', 'fast');
    expect(calls).toBe(1);
    expect(a.value.water.frontSpeed).toBe(9);
  });

  it('resets to the defaults', () => {
    const a = new ConfigStore(memStorage());
    a.set('canal', 'width', 6);
    a.reset();
    expect(a.value.canal.width).toBe(DEFAULT_CONFIG.canal.width);
  });

  it('survives corrupt storage and exports JSON', () => {
    const a = new ConfigStore(memStorage('{not json'));
    expect(a.value.canal.width).toBe(DEFAULT_CONFIG.canal.width);
    expect(JSON.parse(a.toJSON()).canal.depth).toBe(1);
  });
});
