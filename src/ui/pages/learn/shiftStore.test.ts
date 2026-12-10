import { describe, expect, it } from 'vitest';
import { useShift } from './shiftStore';

describe('Shift Manager entry', () => {
  it('the trail buttons open the briefing first, not a running shift', () => {
    useShift.getState().brief();
    expect(useShift.getState().phase).toBe('briefing');
    expect(useShift.getState().scene).toBeNull();
  });

  it('"Not now" on the briefing returns to the trail', () => {
    useShift.getState().brief();
    useShift.getState().exit();
    expect(useShift.getState().phase).toBe('intro');
  });
});
