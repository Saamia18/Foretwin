import { describe, expect, it } from 'vitest';
import { CHANNELS } from '../../sim/config';
import { inboundMaterial, outboundMaterial } from '../../sim/graph';
import { MACHINES } from '../../sim/roster';
import { MACHINE_IDS, RUN_STATES } from '../../sim/types';
import type { EdgeVisuals, MachineVisual } from '../types';
import { XRAY, type XrayDrive, type XrayPart } from './defs';
import { faulted, indicatorOn, levelFill, spinAngle } from './drive';

const visual = (o: Partial<MachineVisual> = {}): MachineVisual => ({ status: 'normal', runState: 'running', throughput: 1, heat: 0, vibration: 0, ...o });

describe('X-ray definitions', () => {
  it.each(MACHINE_IDS)('%s has an X-ray built from valid channels, edges, faults and states', (id) => {
    const def = XRAY[MACHINES[id].type];
    expect(def, id).toBeDefined();
    expect(def.parts.length).toBeGreaterThan(0);
    // Draw-call budget: one mesh per part plus one per indicator.
    expect(def.parts.length).toBeLessThanOrEqual(7);
    expect(def.indicators.length).toBeLessThanOrEqual(2);
    expect(new Set(def.parts.map((p) => p.key)).size).toBe(def.parts.length);
    const faults = new Set<string>(MACHINES[id].faults);
    for (const p of def.parts) {
      if (p.drive.kind === 'level') {
        const src = p.drive.source;
        if ('channel' in src) {
          expect(CHANNELS).toContain(src.channel);
          expect(src.full).toBeGreaterThan(0);
        } else {
          expect(src.edge === 'in' ? inboundMaterial(id) : outboundMaterial(id), `${id} ${p.key}`).toBeDefined();
        }
      }
      for (const f of p.faults ?? []) expect(faults.has(f), `${id} ${p.key} ${f}`).toBe(true);
      const geo = p.build();
      expect(geo.getAttribute('position').count).toBeGreaterThan(0);
      geo.dispose();
    }
    for (const ind of def.indicators) expect(RUN_STATES).toContain(ind.state);
  });

  it('gives every machine at least one fault-highlighted part', () => {
    for (const id of MACHINE_IDS) expect(XRAY[MACHINES[id].type].parts.some((p) => (p.faults?.length ?? 0) > 0), id).toBe(true);
  });
});

describe('X-ray drives', () => {
  const level = (source: Extract<XrayDrive, { kind: 'level' }>['source']) => ({ kind: 'level' as const, height: 1, source });

  it('reads levels from channel ratios, clamped, holding the last value through a dropout', () => {
    const d = level({ channel: 'press', full: 2 });
    expect(levelFill(d, 'M2', visual({ ratio: { press: 1 } }), {} as EdgeVisuals, 0)).toBe(0.5);
    expect(levelFill(d, 'M2', visual({ ratio: { press: 9 } }), {} as EdgeVisuals, 0)).toBe(1);
    expect(levelFill(d, 'M2', visual({ ratio: { press: NaN } }), {} as EdgeVisuals, 0.3)).toBe(0.3);
  });

  it('reads levels from the inbound buffer fill', () => {
    const e = inboundMaterial('M4')!;
    const edges = { [e.id]: { fill: 0.4 } } as unknown as EdgeVisuals;
    expect(levelFill(level({ edge: 'in' }), 'M4', visual(), edges, 0)).toBe(0.4);
  });

  it('spins with the motion phase, so a stopped machine holds its angle', () => {
    expect(spinAngle({ kind: 'spin', axis: 'y', rate: 2 }, 3)).toBe(6);
  });

  it('highlights only parts marked for the active fault, and shows run-state indicators', () => {
    const part = { faults: ['capper_jam'] } as unknown as XrayPart;
    expect(faulted(part, visual({ ownFault: 'capper_jam' }))).toBe(true);
    expect(faulted(part, visual({ ownFault: 'chuck_wear' }))).toBe(false);
    expect(faulted(part, visual({ ownFault: '' }))).toBe(false);
    expect(indicatorOn({ state: 'starved', at: [0, 0, 0] }, visual({ runState: 'starved' }))).toBe(true);
    expect(indicatorOn({ state: 'blocked', at: [0, 0, 0] }, visual({ runState: 'starved' }))).toBe(false);
  });
});

describe('X-ray follows the camera', () => {
  it('flying to a machine selects it, so the X-ray switches to that machine', async () => {
    const { useSceneStore } = await import('../sceneStore');
    useSceneStore.getState().focus('M9');
    expect(useSceneStore.getState().selected).toBe('M9');
    useSceneStore.getState().focus('line');
    expect(useSceneStore.getState().selected).toBe('M9');
  });
});

describe('X-ray all', () => {
  it('switches between the selected machine and every machine', async () => {
    const { useSceneStore } = await import('../sceneStore');
    const s = useSceneStore.getState();
    s.setXray(true);
    s.setXrayAll(true);
    expect(useSceneStore.getState().xrayAll).toBe(true);
    s.setXrayAll(false);
    expect(useSceneStore.getState().xrayAll).toBe(false);
    s.setXray(false);
  });
});
