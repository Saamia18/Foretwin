/**
 * One damped speed and phase per machine, stepped once per frame before anything reads it, so
 * a machine's animation (carousel, agitator, fan, turret) and the bottles or beads it moves always
 * agree. Goal = simulator throughput; stops wind down over about a second (motion.ts).
 */
import type { MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { MACHINE_IDS, type MachineId } from '../../sim/types';
import type { MachineVisuals } from '../types';
import { stepSpin, type Spin } from './motion';

export type MachineMotion = Record<MachineId, Spin>;

export function initMotion(machines: MachineVisuals): MachineMotion {
  return Object.fromEntries(MACHINE_IDS.map((id) => [id, { speed: machines[id].throughput, phase: Number(id.slice(1)) * 0.37 }])) as MachineMotion;
}

/** Goal speed: throughput while producing; idle machines (starved, blocked) keep slow motors only where noted by the animators. */
export function motionGoal(v: MachineVisuals[MachineId]): number {
  return v.runState === 'running' ? v.throughput : 0;
}

export function MotionDriver({ machines, motion, reduced }: { machines: MutableRefObject<MachineVisuals>; motion: MutableRefObject<MachineMotion>; reduced: boolean }) {
  useFrame((_, dt) => {
    for (const id of MACHINE_IDS) motion.current[id] = stepSpin(motion.current[id], motionGoal(machines.current[id]), dt, reduced);
  });
  return null;
}
