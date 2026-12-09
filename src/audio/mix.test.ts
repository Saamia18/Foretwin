import { describe, expect, it } from 'vitest';
import { MACHINES_LAYOUT } from '../three/plantLayout';
import { MACHINE_IDS, type MachineId } from '../sim/types';
import {
  alarmPeriod, audibleMachines, clampGain, distanceGain, enteredCritical, humLevel, humPitch, justStopped,
  MAX_MASTER_GAIN, MAX_VOICE_GAIN, panFor, processInterval, RateLimiter, roughness, topLevel, volumeToGain,
} from './mix';

const positions = Object.fromEntries(MACHINE_IDS.map((id) => [id, MACHINES_LAYOUT[id].pos])) as Record<MachineId, [number, number]>;

describe('gain curves', () => {
  it('clamps every gain into a safe range', () => {
    expect(clampGain(5)).toBe(MAX_VOICE_GAIN);
    expect(clampGain(-1)).toBe(0);
    expect(clampGain(Number.NaN)).toBe(0);
    expect(volumeToGain(2)).toBe(MAX_MASTER_GAIN);
    expect(volumeToGain(0.5)).toBeCloseTo(0.25 * MAX_MASTER_GAIN);
  });
  it('falls off with distance but never below a floor', () => {
    expect(distanceGain(0)).toBe(1);
    expect(distanceGain(6)).toBeCloseTo(0.5);
    expect(distanceGain(1000)).toBe(0.05);
  });
  it('silences failed or tripped machines and idles starved ones quietly', () => {
    expect(humLevel('failed', 1)).toBe(0);
    expect(humLevel('tripped', 1)).toBe(0);
    expect(humLevel('starved', 0)).toBeCloseTo(0.25);
    expect(humLevel('running', 1)).toBe(1);
  });
});

describe('pitch and roughness', () => {
  it('rises with throughput', () => {
    expect(humPitch('filler', 1)).toBeGreaterThan(humPitch('filler', 0));
    expect(humPitch('filler', 0)).toBeCloseTo(humPitch('filler', 1) * 0.6);
    expect(humPitch('filler', 7)).toBe(humPitch('filler', 1));
  });
  it('gets rougher with vibration, within 0 to 1', () => {
    expect(roughness(0)).toBe(0);
    expect(roughness(0.8)).toBeGreaterThan(roughness(0.3));
    expect(roughness(3)).toBe(1);
  });
});

describe('pan', () => {
  it('puts a machine to the right of the view on the right, and flips when the camera turns round', () => {
    const l = { x: 0, z: 0, yaw: 0 };
    expect(panFor([5, 0], l)).toBeGreaterThan(0);
    expect(panFor([-5, 0], l)).toBeLessThan(0);
    expect(panFor([5, 0], { ...l, yaw: Math.PI })).toBeLessThan(0);
    expect(Math.abs(panFor([100, 0], l))).toBeLessThanOrEqual(0.8);
  });
});

describe('audible machines', () => {
  it('plays the focused machine plus the three nearest others', () => {
    const at = positions.M6;
    const ids = audibleMachines('M1', positions, { x: at[0], z: at[1], yaw: 0 });
    expect(ids).toHaveLength(4);
    expect(ids[0]).toBe('M1');
    expect(ids).toContain('M6');
    expect(new Set(ids).size).toBe(4);
  });
  it('without focus picks the three nearest', () => {
    const at = positions.M4;
    const ids = audibleMachines(null, positions, { x: at[0], z: at[1], yaw: 0 });
    expect(ids).toHaveLength(3);
    expect(ids[0]).toBe('M4');
  });
});

describe('rate limiting and process sounds', () => {
  it('allows one event per interval', () => {
    const r = new RateLimiter(100);
    expect(r.allow(0)).toBe(true);
    expect(r.allow(50)).toBe(false);
    expect(r.allow(100)).toBe(true);
  });
  it('goes quiet when the machine stops and speeds up with throughput', () => {
    expect(processInterval(0, 500)).toBeNull();
    expect(processInterval(0.5, 500)).toBe(1000);
    expect(processInterval(1, 500)).toBe(500);
    expect(processInterval(1, 50)).toBe(150);
  });
});

describe('alarms', () => {
  it('keeps Watch silent, chimes Warning every 6 s and Critical faster', () => {
    expect(alarmPeriod('normal')).toBeNull();
    expect(alarmPeriod('watch')).toBeNull();
    expect(alarmPeriod('warning')).toBe(6);
    expect(alarmPeriod('critical')!).toBeLessThan(6);
    expect(topLevel(['normal', 'warning', 'watch'])).toBe('warning');
    expect(topLevel([])).toBe('normal');
  });
  it('detects trips and stops, and entering Critical', () => {
    expect(justStopped('running', 'tripped')).toBe(true);
    expect(justStopped('blocked', 'failed')).toBe(true);
    expect(justStopped('failed', 'failed')).toBe(false);
    expect(justStopped(undefined, 'failed')).toBe(false);
    expect(justStopped('running', 'starved')).toBe(false);
    expect(enteredCritical('warning', 'critical')).toBe(true);
    expect(enteredCritical('critical', 'critical')).toBe(false);
  });
});
