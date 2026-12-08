import { describe, expect, it } from 'vitest';
import { BUFFERS, MACHINES, PLANT } from './config';
import { failureTime } from './faults';
import { runPlant, type PlantSnapshot } from './factory';
import { airSpeedFactor } from './plant';
import { NAMED_SCENARIOS, healthyScenario, namedScenario, stopScenario, type ScenarioName } from './scenario';
import { MACHINE_IDS, type MachineId, type RunState, type Sample, type Scenario } from './types';

const EPS = 1e-9;

function sim(seed: number, sc: Scenario) {
  const r = runPlant(seed, sc);
  const at = (m: MachineId, t: number): Sample => r.samples[t * MACHINE_IDS.length + MACHINE_IDS.indexOf(m)]!;
  const first = (m: MachineId, rs: RunState, from = 0) => {
    for (let t = from; t < sc.length; t++) if (at(m, t).runState === rs) return t;
    return -1;
  };
  const fill = (t: number, edge: keyof PlantSnapshot['edges']) => r.plant[t]!.edges[edge];
  return { ...r, at, first, fill };
}

const withStop = (seed: number, machine: MachineId, start: number, end: number, length = 400): Scenario => ({
  ...healthyScenario(seed, length),
  stops: [{ machine, start, end }],
});

describe('starvation', () => {
  it('starts exactly when the inbound buffer empties, and the cause is the stopped machine', () => {
    const s = sim(6, withStop(6, 'M4', 100, 250));
    const t = s.first('M5', 'starved');
    expect(t).toBeGreaterThan(101);
    expect(s.fill(t - 1, 'M4-M5')).toBeLessThanOrEqual(EPS);
    expect(s.fill(t - 2, 'M4-M5')).toBeGreaterThan(EPS);
    expect(s.at('M5', t - 1).runState).toBe('running');
    expect(s.at('M5', t - 1).throughput).toBeGreaterThan(0);
    const m5 = s.at('M5', t);
    expect([m5.throughput, m5.cause, m5.faultType, m5.state]).toEqual([0, 'M4', 'induced', 'healthy']);
    expect(m5.load).toBe(MACHINES.M5.idleLoad);
  });

  it('takes about as long as the buffer content lasts at line speed', () => {
    const s = sim(6, withStop(6, 'M4', 100, 250));
    const content = BUFFERS['M4-M5'].target * BUFFERS['M4-M5'].minutes;
    const speed = s.plant[100]!.lineSpeed;
    expect(Math.abs(s.first('M5', 'starved') - 100 - content / speed)).toBeLessThanOrEqual(2);
  });
});

describe('blocking', () => {
  it('backs up stage by stage to the mixer, whose agitator keeps turning', () => {
    const s = sim(4, withStop(4, 'M5', 80, 400));
    const t4 = s.first('M4', 'blocked');
    const t2 = s.first('M2', 'blocked');
    const t1 = s.first('M1', 'blocked');
    expect(80).toBeLessThan(t4);
    expect(t4).toBeLessThan(t2);
    expect(t2).toBeLessThan(t1);
    expect(s.fill(t4 - 1, 'M4-M5')).toBeGreaterThanOrEqual(1 - EPS);
    expect(s.fill(t2 - 1, 'M2-M4')).toBeGreaterThanOrEqual(1 - EPS);
    expect(s.fill(t1 - 1, 'M1-M2')).toBeGreaterThanOrEqual(1 - EPS);
    for (const m of ['M4', 'M2', 'M1'] as const) expect(s.at(m, t1).cause).toBe('M5');
    const mixer = s.at('M1', t1 + 5);
    expect(mixer.throughput).toBe(0);
    expect(mixer.load).toBe(MACHINES.M1.idleLoad);
    expect(mixer.energy).toBeGreaterThan(0);
  });

  it('recovers after the stop: buffers return towards target and every machine runs again', () => {
    const s = sim(4, withStop(4, 'M5', 80, 140, 480));
    for (const m of MACHINE_IDS) expect(s.at(m, 479).runState).toBe('running');
    expect(Math.abs(s.fill(479, 'M4-M5') - BUFFERS['M4-M5'].target)).toBeLessThan(0.15);
  });
});

describe('named cascades', () => {
  it('filler-stop starves the capper once its buffer empties and backs up to the mixer', () => {
    const sc = namedScenario('filler-stop', 7);
    const spec = sc.faults[0]!;
    if (spec.kind !== 'progressive') throw new Error('expected progressive');
    const s = sim(7, sc);
    const fa = failureTime(spec);
    expect(s.at('M4', fa).runState).toBe('failed');
    const t5 = s.first('M5', 'starved');
    expect(t5).toBeGreaterThan(fa);
    expect(s.at('M5', t5 - 1).bufferIn).toBeLessThanOrEqual(EPS);
    expect(s.at('M5', t5).cause).toBe('M4');
    const t1 = s.first('M1', 'blocked');
    expect(t1).toBeGreaterThan(s.first('M2', 'blocked'));
    expect(s.at('M1', t1).cause).toBe('M4');
    for (const m of ['M6', 'M7'] as const) expect(s.at(m, sc.length - 1)).toMatchObject({ runState: 'starved', cause: 'M4' });
  });

  it('capper-jam blocks the filler once the buffer between them fills', () => {
    const sc = namedScenario('capper-jam', 7);
    const s = sim(7, sc);
    const t4 = s.first('M4', 'blocked');
    expect(t4).toBeGreaterThan(0);
    expect(s.at('M5', t4 - 1).bufferIn).toBeGreaterThanOrEqual(1 - EPS);
    expect(s.at('M5', t4 - 2).bufferIn).toBeLessThan(1 - EPS);
    expect(s.at('M4', t4)).toMatchObject({ cause: 'M5', faultType: 'induced', throughput: 0 });
  });

  it('chiller loss warms the product and trips the filler into a quality hold after the delay', () => {
    const sc = namedScenario('chiller-failure', 7);
    const s = sim(7, sc);
    const warm = s.plant.findIndex((p) => p.productTemp > PLANT.product.tripLimit);
    const trip = s.first('M4', 'tripped');
    expect(warm).toBeGreaterThan(0);
    expect(trip).toBeGreaterThanOrEqual(warm + PLANT.product.tripDelay);
    expect(trip).toBeLessThanOrEqual(warm + PLANT.product.tripDelay + 1);
    expect(s.at('M4', trip)).toMatchObject({ cause: 'M3', faultType: 'induced', throughput: 0, state: 'healthy' });
    expect(s.at('M5', sc.length - 1)).toMatchObject({ runState: 'starved', cause: 'M3' });
  });

  it('conveyor drive stop starves capper, labeller and packer at once and blocks the filler when its buffer fills', () => {
    const s = sim(9, withStop(9, 'M8', 100, 160, 480));
    for (const m of ['M5', 'M6', 'M7'] as const) {
      expect(s.at(m, 99).runState).toBe('running');
      expect(s.at(m, 100)).toMatchObject({ runState: 'starved', cause: 'M8', throughput: 0 });
    }
    expect(s.at('M4', 100).runState).toBe('running');
    const t4 = s.first('M4', 'blocked', 100);
    expect(t4).toBeLessThan(160);
    expect(s.fill(t4 - 1, 'M4-M5')).toBeGreaterThanOrEqual(1 - EPS);
    expect(s.at('M4', t4).cause).toBe('M8');
    // Belts stopped: the downstream accumulation conveyors hold their bottles.
    expect(s.fill(150, 'M5-M6')).toBe(s.fill(100, 'M5-M6'));
    expect(s.fill(150, 'M6-M7')).toBe(s.fill(100, 'M6-M7'));
    expect(s.fill(130, 'M8-M5')).toBe(0);
    for (const m of MACHINE_IDS) expect(s.at(m, 479).runState).toBe('running');
  });

  it('compressor air loss slows the capper and packer, then trips them', () => {
    const sc = namedScenario('compressor-air-loss', 7);
    const s = sim(7, sc);
    const trip = s.first('M5', 'tripped');
    expect(trip).toBeGreaterThan(0);
    const slowed = s.samples.find((x) => x.machine === 'M5' && x.t < trip && x.runState === 'running' && x.cause === 'M9');
    expect(slowed).toBeDefined();
    expect(slowed!.throughput).toBeLessThan(s.plant[slowed!.t]!.lineSpeed);
    expect(s.at('M5', trip).cause).toBe('M9');
    expect(s.first('M7', 'tripped')).toBeGreaterThan(0);
  });

  it('air speed factor: 1 above the slow pressure, minSpeed at the trip pressure', () => {
    expect(airSpeedFactor(PLANT.air.slowBelow + 1)).toBe(1);
    expect(airSpeedFactor(PLANT.air.tripBelow)).toBeCloseTo(PLANT.air.minSpeed, 9);
    expect(airSpeedFactor((PLANT.air.tripBelow + PLANT.air.slowBelow) / 2)).toBeCloseTo((1 + PLANT.air.minSpeed) / 2, 9);
  });
});

describe('bounds', () => {
  const cases: Array<[string, number, Scenario]> = (Object.keys(NAMED_SCENARIOS) as ScenarioName[]).map((n) => [n, 3, namedScenario(n, 3)]);
  for (const m of MACHINE_IDS) cases.push([`stop ${m}`, 5, stopScenario(5, m)]);

  it.each(cases)('%s: throughput and every edge fill stay within 0 to 1', (_n, seed, sc) => {
    const s = runPlant(seed, sc);
    for (const x of s.samples) {
      expect(x.throughput).toBeGreaterThanOrEqual(0);
      expect(x.throughput).toBeLessThanOrEqual(1);
    }
    for (const p of s.plant) {
      for (const v of Object.values(p.edges)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });

  it('healthy runs hold every buffer at its target', () => {
    const s = runPlant(2, healthyScenario(2));
    for (const p of s.plant) {
      for (const [e, b] of Object.entries(BUFFERS)) expect(p.edges[e as keyof typeof BUFFERS]).toBeCloseTo(b.target, 9);
    }
  });
});
