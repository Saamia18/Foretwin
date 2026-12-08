import { describe, expect, it } from 'vitest';
import { BOTTLE_PITCH, BOTTLE_R, queueCount, type QueueSpec } from '../queueLayout';
import { BOTTLE_SEGMENTS, CONVEYOR } from '../plantLayout';
import { queueTail, segmentLayout, stepGap } from './flowLayout';
import { stepSpin, windSpeed } from './motion';

const spec: QueueSpec = { x0: 0, x1: 2, capacity: 24, z: 1, width: 0.5 };

describe('segmentLayout', () => {
  it('queued bottles match the buffer level to within one bottle, on every real segment', () => {
    for (const seg of BOTTLE_SEGMENTS) {
      const s: QueueSpec = { x0: seg.x0, x1: seg.x1, capacity: seg.bottles, z: CONVEYOR.z, width: CONVEYOR.width - 0.06 };
      for (let f = 0; f <= 1.0001; f += 0.05) {
        const n = segmentLayout({ spec: s, fill: f, travel: 0 }).queued.length;
        expect(n).toBe(queueCount(f, seg.bottles));
        expect(Math.abs(n - f * seg.bottles)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('moving bottles move at belt speed: x shifts by speed x time (mod pitch)', () => {
    const speed = 0.3;
    const a = segmentLayout({ spec, fill: 0, travel: speed * 1.0 }).moving;
    const b = segmentLayout({ spec, fill: 0, travel: speed * 1.1 }).moving;
    expect(b[1]! - a[1]!).toBeCloseTo(speed * 0.1, 9);
    for (let i = 1; i < a.length; i++) expect(a[i]! - a[i - 1]!).toBeCloseTo(BOTTLE_PITCH, 9);
  });

  it('a stopped belt freezes the moving bottles', () => {
    expect(segmentLayout({ spec, fill: 0.2, travel: 5 }).moving).toEqual(segmentLayout({ spec, fill: 0.2, travel: 5 }).moving);
  });

  it('moving bottles stay a pitch clear of the queue and never overlap it', () => {
    for (const f of [0, 0.25, 0.5, 0.9]) {
      const { moving, queued, tail } = segmentLayout({ spec, fill: f, travel: 0.37 });
      expect(tail).toBeCloseTo(queueTail(f, spec), 12);
      for (const x of moving) {
        expect(x).toBeLessThan(tail - BOTTLE_PITCH + 1e-9);
        for (const [qx, qz] of queued) expect(Math.hypot(qx - x, qz - spec.z)).toBeGreaterThanOrEqual(2 * BOTTLE_R - 1e-9);
      }
    }
  });

  it('a full buffer leaves no moving bottles; an empty one leaves no queue', () => {
    expect(segmentLayout({ spec, fill: 1, travel: 0 }).moving).toHaveLength(0);
    expect(segmentLayout({ spec, fill: 0, travel: 0 }).queued).toHaveLength(0);
  });

  it('skips bottles inside the gap', () => {
    const gap = { start: 0, end: 0.8 };
    const { moving } = segmentLayout({ spec, fill: 0, travel: 0, gap });
    expect(moving.every((x) => x - spec.x0 >= 0.8)).toBe(true);
    expect(moving.length).toBeGreaterThan(0);
  });
});

describe('stepGap', () => {
  it('opens at the upstream end while the source is stopped, then travels away when it restarts', () => {
    let g = stepGap(null, 0.2, false, 2);
    expect(g).toEqual({ start: 0, end: 0.2 });
    g = stepGap(g, 0.3, false, 2);
    expect(g).toEqual({ start: 0, end: 0.5 });
    g = stepGap(g, 0.4, true, 2);
    expect(g!.start).toBeCloseTo(0.4, 12);
    expect(g!.end).toBeCloseTo(0.9, 12);
    expect(stepGap(g, 1.7, true, 2)).toBeNull();
    expect(stepGap(null, 1, true, 2)).toBeNull();
  });

  it('is capped at the segment length', () => {
    expect(stepGap({ start: 0, end: 1.9 }, 1, false, 2)).toEqual({ start: 0, end: 2 });
  });
});

describe('wind-down', () => {
  it('eases to a stop over about a second, never instantly', () => {
    let s = { speed: 1, phase: 0 };
    s = stepSpin(s, 0, 1 / 60);
    expect(s.speed).toBeGreaterThan(0.9);
    for (let i = 0; i < 90; i++) s = stepSpin(s, 0, 1 / 60);
    expect(s.speed).toBeLessThan(0.05);
    expect(s.phase).toBeGreaterThan(0.2);
  });

  it('stops under reduced motion', () => {
    expect(windSpeed(1, 1, 0.016, true)).toBe(0);
  });
});
