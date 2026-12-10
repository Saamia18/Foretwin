/**
 * The bottle line from the filler outfeed to the packer pick table, as persistent bottles. Pure.
 *
 * Every bottle keeps its identity from the moment the filler releases it until the packer picks it,
 * so nothing vanishes or pops at a handoff. The line alternates accumulation segments (one per
 * simulator buffer edge) and machine zones (capper, labeller, packer infeed):
 *
 * - Free bottles ride the belt at the belt speed and ease (constant deceleration) onto the next
 *   free slot at the tail of the queue, or up behind the bottle ahead.
 * - Settled bottles fill the queue slots of queueLayout lane by lane. The machine downstream
 *   releases one bottle per pitch it conveys; between releases the whole queue creeps forward
 *   continuously (phase P), so a steady queue still moves.
 * - Zone bottles move at the machine's own damped speed: its throughput while running, the belt
 *   speed while starved (it runs empty), zero while blocked, tripped or failed.
 *
 * The queue follows the simulator's edge fill, interpolated between ticks; if the simulator moves
 * faster than bottles can (5x and 30x), bottles are added or removed at the queue tail so the
 * pile-up stays within one bottle of the interpolated buffer level.
 */
import type { MachineId } from '../../sim/types';
import { BOTTLE_SEGMENTS, beltInfeed, beltOutfeed, CONVEYOR, type BottleSegment } from '../plantLayout';
import { BOTTLE_PITCH as PITCH, lanesFor, queueCount, queueSlot, type QueueSpec } from '../queueLayout';
import type { EdgeVisuals, MachineVisuals } from '../types';
import { BELT_SPEED, windSpeed } from './motion';

export interface LineBottle { id: number; x: number; z: number; v: number }

/** Deceleration onto a slot or behind another bottle, scene units / s^2. */
export const DECEL = 2;
/** Minimum centre distance of single-file bottles (just over a bottle diameter). */
const GAP = 0.13;
/** A stage accepts a new bottle once its most upstream bottle is this far in. */
const ROOM = 0.13;
/** Release speed-up / slow-down while the queue is longer / shorter than the simulator's buffer. */
const FAST = 1.3;
const SLOW = 0.8;

export interface LineInput {
  machines: MachineVisuals;
  edges: EdgeVisuals;
  /** Simulator sample time; a change marks a new tick. */
  tick: number;
  /** Damped belt speed this frame (Conveyor), scene units / s. */
  beltSpeed: number;
  /** Frame time, s (clamped to [0, 0.1] here). */
  dt: number;
  reduced?: boolean;
}

interface Seg {
  def: BottleSegment; spec: QueueSpec; lanes: number; rows: number; queue: LineBottle[][]; free: LineBottle[]; P: number; from: number; to: number;
}
interface Zone { id: MachineId; x0: number; x1: number; speed: number; bottles: LineBottle[] }

/** A machine is producing output this sample. */
export function producing(machines: MachineVisuals, id: MachineId): boolean {
  const v = machines[id];
  return v.runState === 'running' && v.throughput > 0.02;
}

/**
 * Speed limit for a bottle d behind a target that has already moved this frame at speed c: brake at
 * constant deceleration on top of following the target, and never overshoot it (land exactly).
 */
export function approach(d: number, c: number, dt: number): number {
  if (d <= 0) return 0;
  return Math.max(0, Math.min(Math.sqrt(2 * DECEL * d) + Math.max(0, c), dt > 0 ? d / dt : Infinity));
}

/** Move a towards b by at most step. */
const ease = (a: number, b: number, step: number) => a + Math.max(-step, Math.min(step, b - a));
const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

export class BottleLine {
  readonly segs: Seg[];
  readonly zones: Zone[];
  private id = 1;
  private seeded = false;
  private spawnAcc = 0;
  private lastTick = NaN;
  /** Each settled bottle's slot x last frame, for the slot's own speed. */
  private slotX = new Map<number, number>();
  private age = 0;
  private period = 1;

  /** `end`: x where the packer picks bottles off the belt. */
  constructor(readonly end: number = CONVEYOR.x1) {
    this.segs = BOTTLE_SEGMENTS.map((def) => {
      const spec: QueueSpec = { x0: def.x0, x1: def.x1, capacity: def.bottles, z: CONVEYOR.z, width: CONVEYOR.width - 0.06 };
      const lanes = lanesFor(spec);
      return { def, spec, lanes, rows: Math.ceil(def.bottles / lanes), queue: Array.from({ length: lanes }, () => []), free: [], P: 0, from: 0, to: 0 };
    });
    this.zones = BOTTLE_SEGMENTS.map((def, k) => ({
      id: def.to, x0: beltInfeed(def.to), x1: k === BOTTLE_SEGMENTS.length - 1 ? Math.max(end, beltInfeed(def.to)) : beltOutfeed(def.to), speed: 0, bottles: [],
    }));
  }

  /** Every bottle on the line. */
  bottles(): LineBottle[] {
    return [...this.segs.flatMap((s) => [...s.queue.flat(), ...s.free]), ...this.zones.flatMap((z) => z.bottles)];
  }

  /** Bottles in the queue on segment k (a bottle joins it once within a pitch of its slot). */
  queued(k: number): number {
    return this.settled(this.segs[k]!);
  }

  private settled(s: Seg): number {
    return s.queue.reduce((a, l) => a + l.length, 0);
  }

  /** The buffer level the queue is following on segment k, in bottles (interpolated between ticks). */
  target(k: number): number {
    const s = this.segs[k]!;
    return queueCount(this.fillNow(s), s.spec.capacity);
  }

  step(inp: LineInput): void {
    const dt = Math.min(0.1, Math.max(0, Number.isFinite(inp.dt) ? inp.dt : 0));
    const vb = inp.reduced ? 0 : Math.max(0, inp.beltSpeed);
    this.trackTicks(inp, dt);
    if (!this.seeded) this.seed(inp);
    for (const z of this.zones) z.speed = windSpeed(z.speed, this.zoneGoal(inp.machines, z.id, vb), dt, inp.reduced);
    for (let k = this.segs.length - 1; k >= 0; k--) {
      this.stepZone(k, dt);
      this.stepSeg(k, inp, vb, dt);
    }
    this.spawn(inp, vb, dt);
  }

  private zoneGoal(m: MachineVisuals, id: MachineId, vb: number): number {
    const v = m[id];
    if (v.runState === 'running') return BELT_SPEED * clamp01(v.throughput);
    return v.runState === 'starved' ? vb : 0;
  }

  /** Edge fills, interpolated from the previous tick's value to the latest over one tick period. */
  private trackTicks(inp: LineInput, dt: number): void {
    this.age += dt;
    const fresh = inp.tick !== this.lastTick;
    if (fresh && Number.isFinite(this.lastTick) && this.age > 0) this.period = this.period * 0.7 + Math.min(2, this.age) * 0.3;
    for (const s of this.segs) {
      const f = clamp01(inp.edges[s.def.edge]?.fill ?? 0);
      if (!this.seeded) s.from = s.to = f;
      else if (fresh) {
        s.from = this.fillNow(s);
        s.to = f;
      }
    }
    if (fresh) {
      this.lastTick = inp.tick;
      this.age = 0;
    }
  }

  private fillNow(s: Seg): number {
    return s.from + (s.to - s.from) * Math.min(1, this.age / Math.max(1e-3, this.period));
  }

  /** Where the bottle at row r of a lane should be: between its slot and the one ahead, by the lane's phase. */
  private slotAt(s: Seg, lane: number, r: number): [number, number] {
    const u = (s.P - lane) / s.lanes;
    const q = u - Math.floor(u);
    const a = queueSlot(s.spec, r * s.lanes + lane);
    const b: [number, number] = r === 0 ? [s.def.x1, s.spec.z] : queueSlot(s.spec, (r - 1) * s.lanes + lane);
    return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
  }

  /** The frontmost free slot: the lane whose next slot is furthest downstream (and still on the segment). */
  private joinLane(s: Seg): number {
    let best = 0;
    let bx = -Infinity;
    for (let l = 0; l < s.lanes; l++) {
      const r = s.queue[l]!.length;
      const x = r < s.rows ? this.slotAt(s, l, r)[0] : -Infinity;
      if (x > bx) {
        bx = x;
        best = l;
      }
    }
    return best;
  }

  /** x of the most upstream bottle on a segment (Infinity when empty). */
  private lastX(s: Seg): number {
    let x = Infinity;
    for (const b of s.free) x = Math.min(x, b.x);
    for (const l of s.queue) for (const b of l) x = Math.min(x, b.x);
    return x;
  }

  private zoneRoom(z: Zone): boolean {
    const last = z.bottles[z.bottles.length - 1];
    return !last || last.x - z.x0 >= ROOM;
  }

  private stepZone(k: number, dt: number): void {
    const z = this.zones[k]!;
    const next = this.segs[k + 1];
    const open = !next || this.lastX(next) - next.def.x0 >= ROOM;
    const keep: LineBottle[] = [];
    let ahead: LineBottle | null = null;
    for (const b of z.bottles) {
      let v = z.speed;
      if (ahead) v = Math.min(v, approach(ahead.x - GAP - b.x, ahead.v, dt));
      else if (!open) v = Math.min(v, approach(z.x1 - b.x, 0, dt));
      b.v = v;
      b.x += v * dt;
      b.z = CONVEYOR.z;
      ahead = b;
      if (keep.length === 0 && open && b.x >= z.x1) {
        if (next) next.free.push(b); // otherwise the packer has picked it
        continue;
      }
      keep.push(b);
    }
    z.bottles = keep;
  }

  private stepSeg(k: number, inp: LineInput, vb: number, dt: number): void {
    const s = this.segs[k]!;
    const zone = this.zones[k]!;
    const n = this.target(k);
    const runs = producing(inp.machines, s.def.to);
    // 1. Release: the machine downstream takes one bottle per pitch it conveys; the queue creeps meanwhile.
    let m = this.settled(s);
    if (m > 0 && runs) {
      let dP = (zone.speed / PITCH) * (m > n ? FAST : m < n ? SLOW : 1) * dt;
      while (dP > 0) {
        const next = Math.floor(s.P) + 1;
        if (s.P + dP < next) {
          s.P += dP;
          break;
        }
        const lane = next % s.lanes;
        const head = s.queue[lane]![0];
        if (head && (!this.zoneRoom(zone) || head.x < s.def.x1 - 0.003)) {
          s.P = Math.max(s.P, next - 1e-6);
          break;
        }
        dP -= next - s.P;
        s.P = next;
        if (head) {
          s.queue[lane]!.shift();
          head.x = s.def.x1;
          head.z = s.spec.z;
          head.v = zone.speed;
          this.slotX.delete(head.id);
          zone.bottles.push(head);
        }
      }
    }
    // 2. Settled bottles move onto their creeping slots (never backwards: one ahead of its slot waits for it).
    s.queue.forEach((lane, l) =>
      lane.forEach((b, r) => {
        const [x, z] = this.slotAt(s, l, r);
        const last = this.slotX.get(b.id);
        const c = last !== undefined && dt > 0 && Math.abs(x - last) < PITCH * 0.5 ? (x - last) / dt : 0;
        this.slotX.set(b.id, x);
        b.v = Math.min(approach(x - b.x, c, dt), Math.max(vb, c));
        b.x += b.v * dt;
        b.z = ease(b.z, z, 0.6 * Math.max(Math.abs(b.v), vb) * dt);
      }),
    );
    // 3. Free bottles ride the belt; the front one joins the queue tail once within a pitch of its slot.
    const keep: LineBottle[] = [];
    let ahead: LineBottle | null = null;
    const through = runs && this.zoneRoom(zone);
    const hold = queueSlot(s.spec, 0)[0];
    for (const b of s.free) {
      let v = vb;
      if (ahead) {
        v = Math.min(v, approach(ahead.x - GAP - b.x, ahead.v, dt));
      } else if (m === 0 && n === 0) {
        // Empty buffer: straight through to the machine, or wait at the first slot while it is not taking bottles.
        if (!through) v = Math.min(v, approach(hold - b.x, 0, dt));
        b.v = v;
        b.x += v * dt;
        b.z = ease(b.z, s.spec.z, 0.6 * vb * dt);
        if (through && b.x >= s.def.x1) {
          zone.bottles.push(b);
          continue;
        }
        keep.push(b);
        ahead = b;
        continue;
      } else {
        const lane = this.joinLane(s);
        const r = s.queue[lane]!.length;
        const [tx] = this.slotAt(s, lane, r);
        if (r < s.rows && tx - b.x <= PITCH) {
          s.queue[lane]!.push(b);
          this.slotX.set(b.id, tx);
          m++;
          continue; // moves with the queue from the next frame
        }
        v = Math.min(v, approach(tx - b.x, 0, dt));
      }
      b.v = v;
      b.x += v * dt;
      b.z = ease(b.z, s.spec.z, 0.6 * vb * dt);
      keep.push(b);
      ahead = b;
    }
    s.free = keep;
    this.reconcile(s, n);
  }

  /** Keep the queue within one bottle of the buffer level when the simulator outruns the bottles. */
  private reconcile(s: Seg, n: number): void {
    let m = this.settled(s);
    while (m > n + 1) {
      let longest = 0;
      for (let l = 1; l < s.lanes; l++) if (s.queue[l]!.length >= s.queue[longest]!.length) longest = l;
      const gone = s.queue[longest]!.pop();
      if (gone) this.slotX.delete(gone.id);
      m = this.settled(s);
    }
    while (m < n - 1) {
      const lane = this.joinLane(s);
      const r = s.queue[lane]!.length;
      if (r >= s.rows) break;
      const [x, z] = this.slotAt(s, lane, r);
      // Prefer the front free bottle: it joins now and glides to its slot. Only an empty belt gets a new bottle.
      const b = s.free.shift() ?? { id: this.id++, x, z, v: 0 };
      s.queue[lane]!.push(b);
      m = this.settled(s);
    }
  }

  /** The filler releases a bottle onto the belt every pitch of belt travel while it produces. */
  private spawn(inp: LineInput, vb: number, dt: number): void {
    const s = this.segs[0]!;
    if (!producing(inp.machines, s.def.from)) return;
    this.spawnAcc += vb * dt;
    if (this.spawnAcc < PITCH) return;
    if (this.lastX(s) - s.def.x0 < ROOM) {
      this.spawnAcc = PITCH;
      return;
    }
    this.spawnAcc -= PITCH;
    s.free.push({ id: this.id++, x: s.def.x0 + Math.min(this.spawnAcc, PITCH), z: s.spec.z, v: vb });
  }

  /** First frame: a steady line matching the current buffer levels. */
  private seed(inp: LineInput): void {
    this.seeded = true;
    this.segs.forEach((s, k) => {
      const n = this.target(k);
      for (let i = 0; i < n; i++) {
        const lane = this.joinLane(s);
        const [x, z] = this.slotAt(s, lane, s.queue[lane]!.length);
        s.queue[lane]!.push({ id: this.id++, x, z, v: 0 });
      }
      // First free bottle half a cycle short of joining (it joins within a pitch of the next slot).
      const lane = this.joinLane(s);
      const tail = n > 0 ? this.slotAt(s, lane, s.queue[lane]!.length)[0] - PITCH * 1.5 : s.def.x1 - PITCH * 0.5;
      const xs: number[] = [];
      if (k > 0 || producing(inp.machines, s.def.from)) for (let x = tail; x >= s.def.x0; x -= PITCH) xs.push(x);
      for (const x of xs) s.free.push({ id: this.id++, x, z: s.spec.z, v: inp.beltSpeed });
      if (k === 0) this.spawnAcc = xs.length ? xs[xs.length - 1]! - s.def.x0 : 0;
    });
    for (const z of this.zones) {
      z.speed = this.zoneGoal(inp.machines, z.id, inp.beltSpeed);
      if (!producing(inp.machines, z.id)) continue;
      for (let x = z.x1 - PITCH * 0.5; x >= z.x0; x -= PITCH) z.bottles.push({ id: this.id++, x, z: CONVEYOR.z, v: z.speed });
    }
  }
}
