import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type Config } from '../src/core/config';
import { PANEL_SCHEMA } from '../src/ui/panel';

describe('tuning panel schema', () => {
  it('points every control at a real config value of the matching type', () => {
    for (const ctl of PANEL_SCHEMA) {
      const group = DEFAULT_CONFIG[ctl.group] as unknown as Record<string, unknown>;
      expect(group, `${ctl.group}.${ctl.key}`).toHaveProperty(ctl.key);
      const v = group[ctl.key];
      if (ctl.kind === 'range') expect(typeof v).toBe('number');
      if (ctl.kind === 'bool') expect(typeof v).toBe('boolean');
      if (ctl.kind === 'select') {
        expect(typeof v).toBe('string');
        expect(ctl.options).toContain(v);
      }
      if (ctl.kind === 'color') expect(String(v)).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('covers every tunable value in the config', () => {
    const have = new Set(PANEL_SCHEMA.map((c) => `${c.group}.${c.key}`));
    for (const g of Object.keys(DEFAULT_CONFIG) as Array<keyof Config>) {
      for (const k of Object.keys(DEFAULT_CONFIG[g]))
        expect(have.has(`${g}.${k}`), `${g}.${k}`).toBe(true);
    }
  });

  it('keeps each default inside its slider range', () => {
    for (const ctl of PANEL_SCHEMA) {
      if (ctl.kind !== 'range') continue;
      const v = (DEFAULT_CONFIG[ctl.group] as unknown as Record<string, number>)[ctl.key] as number;
      expect(v).toBeGreaterThanOrEqual(ctl.min as number);
      expect(v).toBeLessThanOrEqual(ctl.max as number);
    }
  });
});
