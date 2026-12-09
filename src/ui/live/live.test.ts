import { describe, expect, it } from 'vitest';
import { CHANNEL_SPECS, OUTPUT } from '../../sim/config';
import { initFactory, stepFactory, type FactoryStep } from '../../sim/factory';
import { injectFault, stopNow } from '../../sim/interventions';
import { healthyScenario } from '../../sim/scenario';
import type { Scenario } from '../../sim/types';
import { diffEvents } from './events';
import { arcPath, bandOf, gaugeAngle, gaugeZones } from './gauge';
import { mmss, simClock } from './labels';
import { cartonsIn, summarize } from './summary';

function steps(scenario: Scenario, n: number, from?: FactoryStep): FactoryStep[] {
  let state = from?.state ?? initFactory(7, scenario);
  const out: FactoryStep[] = [];
  for (let i = 0; i < n; i++) {
    const s = stepFactory(state, scenario);
    out.push(s);
    state = s.state;
  }
  return out;
}

describe('event log', () => {
  const base = healthyScenario(7);
  const warm = steps(base, 30).at(-1)!;

  it('logs the cascade with root causes from the simulator', () => {
    const sc = injectFault(base, 'M4', 'bearing_seizure', warm.state.t, 0.5);
    const run = [warm, ...steps(sc, 40, warm)];
    const lines = run.slice(1).flatMap((s, i) => diffEvents(run[i]!, s)).map((e) => e.text);
    expect(lines).toContain('M4 Rotary filler failed: bearing seizure');
    expect(lines).toContain('M5 Capper starved: rotary filler stopped');
    expect(lines.findIndex((l) => l.startsWith('M4'))).toBeLessThan(lines.findIndex((l) => l.startsWith('M5')));
  });

  it('says why a stopped machine is tripped, and logs nothing without a change', () => {
    const sc = stopNow(base, 'M6', warm.state.t);
    const [a] = steps(sc, 1, warm);
    expect(diffEvents(warm, a!).map((e) => e.text)).toEqual(['M6 Labeller tripped: stopped by operator']);
    expect(diffEvents(a!, a!)).toEqual([]);
    expect(diffEvents(null, a!)).toEqual([]);
  });
});

describe('plant summary', () => {
  it('reads output from the packer and counts machines running', () => {
    const s = steps(healthyScenario(7), 30).at(-1)!;
    const sum = summarize(s, 12.7);
    const packer = s.samples.find((x) => x.machine === 'M7')!;
    expect(sum.bottlesPerMin).toBeCloseTo(packer.throughput * OUTPUT.ratedBottlesPerMinute);
    expect(sum.cartons).toBe(12);
    expect(sum.total).toBe(9);
    expect(sum.running).toBe(s.samples.filter((x) => x.runState === 'running').length);
    expect(sum.buffers).toHaveLength(5);
    expect(cartonsIn(s)).toBeCloseTo(sum.cartonsPerMin);
  });
});

describe('gauge and labels', () => {
  it('maps values to bands and angles', () => {
    const z = gaugeZones(CHANNEL_SPECS.M4.vib);
    expect(z.warn).toBeLessThan(z.limit);
    expect(bandOf(CHANNEL_SPECS.M4.vib.nominal, z)).toBe('ok');
    expect(bandOf(z.limit, z)).toBe('crit');
    expect(bandOf(NaN, z)).toBe('ok');
    expect(gaugeAngle(0, z.max)).toBe(-120);
    expect(gaugeAngle(1e9, z.max)).toBe(120);
    expect(arcPath(50, 50, 40, -120, 120)).toMatch(/^M .* A 40 40 0 1 1 /);
  });

  it('formats sim time and stale time', () => {
    expect(simClock(0)).toBe('06:00');
    expect(simClock(75)).toBe('07:15');
    expect(mmss(12)).toBe('00:12');
    expect(mmss(125)).toBe('02:05');
  });
});
