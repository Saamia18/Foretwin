/**
 * Headless bottle-flow checks: the live simulator stepped at 60 fps, its scene data fed to the
 * bottle line exactly as the 3D scene does (belt speed damped like Conveyor.tsx).
 */
import { describe, expect, it } from 'vitest';
import type { Speed } from '../../sim/clock';
import type { MachineId } from '../../sim/types';
import { createCore, repairCore, stopCore, tickCore, toSceneData, type LiveCore } from '../../ui/liveCore';
import { BOTTLE_PITCH } from '../queueLayout';
import { BottleLine, type LineBottle } from './bottleLine';
import { packerPickX } from './emitters';
import { BELT_SPEED, windSpeed } from './motion';

const DT = 1 / 60;
type Frame = { n: number; core: LiveCore; line: BottleLine; belt: number; prev: Map<number, LineBottle>; cur: Map<number, LineBottle> };

function harness(speed: Speed = 1) {
  let core = createCore('healthy', undefined, speed);
  let scene = toSceneData(core.last);
  const line = new BottleLine(packerPickX());
  let belt = BELT_SPEED * scene.machines.M8.throughput;
  let cur = new Map<number, LineBottle>();
  let n = 0;
  return {
    act(f: (c: LiveCore) => LiveCore) {
      core = f(core);
    },
    frame(): Frame {
      let last = null as LiveCore['last'] | null;
      core = tickCore(core, DT * 1000, (s) => (last = s));
      if (last) scene = toSceneData(last);
      belt = windSpeed(belt, BELT_SPEED * Math.min(1, Math.max(0, scene.machines.M8.throughput)), DT);
      line.step({ machines: scene.machines, edges: scene.edges, tick: scene.plant.t, beltSpeed: belt, dt: DT });
      const prev = cur;
      cur = new Map(line.bottles().map((b) => [b.id, { ...b }]));
      return { n: n++, core, line, belt, prev, cur };
    },
    runState: (id: MachineId) => scene.machines[id].runState,
  };
}

/** Largest speed anything on the line may move at this frame: the belt or any machine zone. */
const vmax = (f: Frame) => Math.max(f.belt, ...f.line.zones.map((z) => z.speed));

function checkDisplacement(f: Frame) {
  const limit = 1.5 * vmax(f) * DT + 1e-9;
  for (const [id, b] of f.cur) {
    const p = f.prev.get(id);
    if (!p) continue;
    const d = Math.hypot(b.x - p.x, b.z - p.z);
    if (d > limit) throw new Error(`frame ${f.n}: bottle ${id} moved ${d.toFixed(4)} > ${limit.toFixed(4)} at x ${p.x.toFixed(3)}`);
  }
}

function checkQueues(f: Frame) {
  f.line.segs.forEach((_, k) => expect(Math.abs(f.line.queued(k) - f.line.target(k))).toBeLessThanOrEqual(1));
}

describe('bottle line, baseline run', () => {
  for (const speed of [1, 5, 30] as Speed[]) {
    it(`moves continuously with no jumps, pops or stalls at ${speed}x`, () => {
      const h = harness(speed);
      const x0 = h.frame().line.segs[0]!.def.x0;
      const end = packerPickX();
      let spawned = 0;
      let picked = 0;
      for (let i = 0; i < 60 * 8; i++) {
        const f = h.frame();
        checkDisplacement(f);
        checkQueues(f);
        // Bottles appear only at the filler outfeed and leave only at the packer pick table.
        for (const [id, b] of f.cur) if (!f.prev.has(id)) {
          expect(b.x, `bottle ${id} appeared mid-line`).toBeLessThanOrEqual(x0 + BOTTLE_PITCH + 1e-9);
          spawned++;
        }
        for (const [id, b] of f.prev) if (!f.cur.has(id)) {
          expect(b.x, `bottle ${id} vanished mid-line`).toBeGreaterThanOrEqual(end - BOTTLE_PITCH * 0.5);
          picked++;
        }
        // On every running segment something is moving: no frozen conveyor.
        if (f.belt > 0.05) {
          for (const s of f.line.segs) {
            const moving = [...f.cur.values()].some((b) => {
              const p = f.prev.get(b.id);
              return p && b.x >= s.def.x0 && b.x <= s.def.x1 && b.x - p.x > 1e-6;
            });
            expect(moving, `segment ${s.def.edge} frozen at frame ${f.n}`).toBe(true);
          }
        }
      }
      // A steady line: bottles keep being filled and picked.
      expect(spawned).toBeGreaterThan(10);
      expect(picked).toBeGreaterThan(10);
    });
  }

  it('keeps free bottles at belt speed between the filler and the first queue', () => {
    const h = harness(1);
    for (let i = 0; i < 120; i++) h.frame();
    const f = h.frame();
    const s = f.line.segs[0]!;
    for (const b of s.free.slice(1)) expect(b.v).toBeCloseTo(f.belt, 6);
  });
});

describe('bottle line, blocked filler', () => {
  it('stops the bottles smoothly when the filler blocks and restarts them when it clears', () => {
    const h = harness(1);
    for (let i = 0; i < 60; i++) checkDisplacement(h.frame());
    h.act((c) => stopCore(c, 'M5')); // capper stops: its inbound conveyor fills, then the filler blocks
    const vNominal = h.frame().belt;
    let blockedAt = -1;
    for (let i = 0; i < 60 * 90 && blockedAt < 0; i++) {
      const f = h.frame();
      checkDisplacement(f);
      checkQueues(f);
      for (const [id, b] of f.cur) {
        const p = f.prev.get(id);
        // Never an instant stop: from moving to standing still in one frame.
        if (p && p.v >= 0.5 * vNominal) expect(b.v, `bottle ${id} stopped dead at frame ${f.n}`).toBeGreaterThan(0.1 * vNominal);
      }
      if (h.runState('M4') === 'blocked') blockedAt = f.n;
    }
    expect(blockedAt).toBeGreaterThan(0);
    // Two seconds later everything between the filler and the capper stands still in an even queue.
    let f = h.frame();
    for (let i = 0; i < 120; i++) {
      f = h.frame();
      checkDisplacement(f);
    }
    const seg = f.line.segs[0]!;
    const onSeg = [...seg.free, ...seg.queue.flat()];
    expect(onSeg.length).toBeGreaterThan(seg.def.bottles - 2);
    for (const b of onSeg) expect(Math.abs(b.v)).toBeLessThan(1e-3);
    // Even spacing in every lane behind its head (the head may be part-way to the capper infeed).
    for (const q of seg.queue) {
      const xs = q.slice(1).map((b) => b.x);
      const gaps = xs.slice(1).map((x, i) => xs[i]! - x);
      expect(gaps.length).toBeGreaterThan(3);
      for (const g of gaps) expect(g).toBeCloseTo(gaps[0]!, 3);
    }

    // Repair the capper: the queue starts creeping again and the filler restarts.
    h.act((c) => repairCore(c, 'M5'));
    let restarted = false;
    let fillerBack = false;
    for (let i = 0; i < 60 * 20; i++) {
      f = h.frame();
      checkDisplacement(f);
      checkQueues(f);
      if (f.line.segs[0]!.queue.flat().some((b) => b.v > 0.01)) restarted = true;
      if (h.runState('M4') === 'running') fillerBack = true;
    }
    expect(restarted).toBe(true);
    expect(fillerBack).toBe(true);
  });
});
