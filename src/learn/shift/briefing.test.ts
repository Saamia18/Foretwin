import { describe, expect, it } from 'vitest';
import { MACHINE_IDS, type MachineId, type RunState } from '../../sim/types';
import type { AlertLevel } from '../../ml/alerts';
import { hudAlerts, shiftBriefing } from './briefing';
import { SHIFT } from './engine';
import { SCORING } from './scoring';

const all = <T,>(v: T) => Object.fromEntries(MACHINE_IDS.map((id) => [id, v])) as Record<MachineId, T>;

describe('shiftBriefing', () => {
  const b = shiftBriefing();
  it('states goal, duration, every action and scoring, from the engine constants', () => {
    expect(b.goal.length).toBeGreaterThan(0);
    expect(b.duration).toContain(`${SHIFT.samples / 60}-hour`);
    expect(b.duration).toContain(`${SHIFT.samples / SHIFT.samplesPerSecond / 60} real minutes`);
    expect(b.actions.map((a) => a.label)).toEqual(['Inspect', 'Schedule maintenance', 'Stop now', 'Slow the line', 'Pause / End shift']);
    expect(b.actions[1]!.detail).toContain(`${SHIFT.maintLead} sim-min`);
    expect(b.actions[2]!.detail).toContain(`${SHIFT.stopLength} sim-min`);
    expect(b.scoring.join(' ')).toContain(`${Math.round(SCORING.weights.output * 100)} %`);
    expect(b.scoring.join(' ')).toContain(`${SCORING.stopPenalty} points`);
  });
});

describe('hudAlerts', () => {
  it('is empty when every machine runs normally', () => {
    expect(hudAlerts(all<RunState>('running'), all<AlertLevel>('normal'))).toEqual([]);
  });

  it('lists raised alerts and stopped machines, most severe first', () => {
    const rs = { ...all<RunState>('running'), M5: 'starved' as RunState };
    const lv = { ...all<AlertLevel>('normal'), M3: 'watch' as AlertLevel, M4: 'critical' as AlertLevel };
    expect(hudAlerts(rs, lv).map((a) => a.id)).toEqual(['M4', 'M3', 'M5']);
  });

  it('still shows run states when the model is not trained', () => {
    const rs = { ...all<RunState>('running'), M2: 'failed' as RunState };
    expect(hudAlerts(rs, null)).toEqual([{ id: 'M2', level: null, runState: 'failed' }]);
  });
});
