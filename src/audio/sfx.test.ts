import { describe, expect, it } from 'vitest';
import { audio, unlock } from './engine';
import { PlantAudio } from './plant';
import { alarm, proc, ui } from './sfx';

describe('without Web Audio (tests, old browsers)', () => {
  it('every sound is a silent no-op', () => {
    unlock();
    expect(audio()).toBeNull();
    expect(() => {
      ui.click(); ui.hover(); ui.success(); ui.wrong(); ui.levelComplete();
      proc.clink(0.1, 0); proc.puff(0.1, 0); alarm.chime(); alarm.relay();
      new PlantAudio().stop();
    }).not.toThrow();
  });
});
