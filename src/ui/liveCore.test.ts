import { describe, expect, it } from 'vitest';
import { machineFailureTime } from '../sim/faults';
import { createCore, pauseCore, speedCore, startSample, tickCore, toSceneData } from './liveCore';

describe('live simulator core', () => {
  it('starts a sudden-fault demo at the stop', () => {
    const c = createCore('filler-stop');
    const f = c.scenario.faults[0]!;
    expect(startSample(c.scenario)).toBe(machineFailureTime(c.scenario.faults, f.machine));
    expect(c.last.plant.t).toBe(startSample(c.scenario));
    expect(c.last.samples.find((s) => s.machine === f.machine)!.runState).toBe('failed');
  });

  it('steps once per second at 1x, 30 per second at 30x, none while paused', () => {
    const c = createCore('healthy');
    expect(tickCore(c, 999)).not.toBe(c);
    expect(tickCore(c, 1000).state.t).toBe(c.state.t + 1);
    expect(tickCore(speedCore(c, 30), 1000).state.t).toBe(c.state.t + 30);
    expect(tickCore(pauseCore(c, true), 5000).state.t).toBe(c.state.t);
  });

  it('is deterministic for a seed', () => {
    expect(createCore('capper-jam').last.plant.edges).toEqual(createCore('capper-jam').last.plant.edges);
  });

  it('maps a step to scene data read straight from the simulator', () => {
    const c = createCore('filler-stop');
    const d = toSceneData(tickCore(c, 1000).last);
    expect(d.machines.M4.runState).toBe('failed');
    expect(d.machines.M4.status).toBe('critical');
    expect(d.machines.M4.ownFault).toBe('bearing_seizure');
    for (const [id, e] of Object.entries(d.edges)) {
      expect(e.fill, id).toBeGreaterThanOrEqual(0);
      expect(e.fill, id).toBeLessThanOrEqual(1);
    }
  });
});
