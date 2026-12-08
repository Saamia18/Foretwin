/**
 * Placeholder visuals until the live simulator is wired in. Built from the simulator's roster,
 * graph and initial plant state (buffers at their targets), so it never disagrees with them.
 * Pure data, no three.js import.
 */
import { BUFFERS, PLANT, SIM, type MaterialEdgeId } from '../sim/config';
import { EDGES, MATERIAL_CHAIN, ROLES } from '../sim/graph';
import { initPlant } from '../sim/plant';
import { MACHINE_IDS, type MachineId } from '../sim/types';
import type { EdgeVisuals, MachineVisual, MachineVisuals, PlantVisual } from './types';

const SPEED = 0.7;
const RUNNING: MachineVisual = { status: 'normal', runState: 'running', throughput: SPEED, heat: 0.18, vibration: 0.1 };

export interface SceneData {
  machines: MachineVisuals;
  edges: EdgeVisuals;
  plant: PlantVisual;
}

function calm(): SceneData {
  const plant = initPlant(SIM.defaultAmbient);
  const machines = {} as MachineVisuals;
  for (const id of MACHINE_IDS) machines[id] = { ...RUNNING };
  const edges = {} as EdgeVisuals;
  for (const e of EDGES) {
    if (e.kind === 'material') {
      const id = e.id as MaterialEdgeId;
      edges[e.id] = { fill: plant.buffers[id] / BUFFERS[id].minutes };
    } else {
      edges[e.id] = { fill: e.kind === 'carrier' ? SPEED : 1 };
    }
  }
  return { machines, edges, plant: { t: 0, productTemp: PLANT.product.setpoint, airPressure: plant.airPressure, lineSpeed: SPEED } };
}

/**
 * "#/?demo=states": a frozen moment of a filler failure for visual review. The filler has failed;
 * upstream machines are blocked (full buffers), downstream ones starved (empty buffers), the last one
 * stopped; the utilities show watch and warning.
 */
function states(): SceneData {
  const { machines, edges, plant } = calm();
  const set = (id: MachineId, v: Partial<MachineVisual>) => (machines[id] = { ...machines[id], ...v });
  const k = MATERIAL_CHAIN.indexOf(ROLES.chilled);
  MATERIAL_CHAIN.forEach((id, i) => {
    if (i < k) set(id, { runState: 'blocked', throughput: 0 });
    if (i > k) set(id, { runState: 'starved', throughput: 0 });
  });
  set(ROLES.chilled, { status: 'critical', runState: 'failed', throughput: 0, heat: 0.95, vibration: 0.9 });
  set(MATERIAL_CHAIN[k + 2]!, { status: 'watch' });
  set(MATERIAL_CHAIN[MATERIAL_CHAIN.length - 1]!, { status: 'stopped', runState: 'tripped' });
  set(ROLES.chiller, { status: 'warning', heat: 0.65, vibration: 0.6 });
  set(ROLES.airSource, { status: 'watch', heat: 0.4, vibration: 0.35 });
  for (const e of EDGES) {
    if (e.kind !== 'material') continue;
    const i = MATERIAL_CHAIN.indexOf(e.to);
    edges[e.id] = { fill: i <= k ? 1 : i === MATERIAL_CHAIN.length - 1 ? 0.15 : 0 };
  }
  return { machines, edges, plant };
}

export function demoVisuals(mode: string | null): SceneData {
  return mode === 'states' ? states() : calm();
}
