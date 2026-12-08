import { describe, expect, it } from 'vitest';
import { demoVisuals } from '../demo';
import { affectedEdges } from './failureEmitter';

describe('affectedEdges', () => {
  it('none on a calm plant', () => {
    expect(affectedEdges(demoVisuals(null).machines)).toEqual([]);
  });
  it('pulses into starved and out of blocked machines', () => {
    const m = demoVisuals(null).machines;
    m.M5 = { ...m.M5, runState: 'starved' };
    m.M2 = { ...m.M2, runState: 'blocked' };
    const e = affectedEdges(m);
    expect(e).toContain('M4-M5');
    expect(e).toContain('M2-M4');
    expect(e).not.toContain('M5-M6');
  });
});
