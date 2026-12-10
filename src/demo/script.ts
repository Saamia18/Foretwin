/**
 * Demo Mode tours, as data: lists of {at, run} steps (seconds of demo time, which stops while the
 * demo is paused). This file holds the shared action types and the 60-second live-twin tour; the
 * Learn, Energy and Lab tours are in pageScripts.ts. Every scenario is a real simulator scenario;
 * captions that describe what happened are generated from the run (captions.ts,
 * pageCaptions.ts), never written here as claims.
 */
import type { EnergyScenario } from '../energy/scenarios';
import type { Speed } from '../sim/clock';
import type { ScenarioName } from '../sim/scenario';
import type { FaultType, MachineId } from '../sim/types';
import type { ViewName } from '../three/types';

export type CaptionGen =
  | 'chiller-alert' | 'chiller-effect' | 'cascade' | 'rootcause'
  | 'energy-flags' | 'energy-flag' | 'energy-schedule'
  | 'lab-cascade' | 'lab-output' | 'lab-compare' | 'lab-recovery';

/** The page each tour runs on. */
export type DemoId = 'twin' | 'learn' | 'energy' | 'lab';

/** Semantic actions; the runner (browser or headless) decides how to perform each. */
export type DemoAction =
  | { do: 'baseline' }
  | { do: 'caption'; text: string }
  | { do: 'captionFrom'; gen: CaptionGen }
  | { do: 'camera'; view: ViewName }
  | { do: 'follow'; on: boolean }
  | { do: 'scenario'; name: ScenarioName }
  | { do: 'speed'; speed: Speed }
  | { do: 'select'; machine: MachineId }
  /** Glide the cursor to a [data-demo] element and click it; `effect` is what the click does (used when the element is not on screen, and by the headless runner). */
  | { do: 'click'; target: string; effect: DemoAction }
  | { do: 'highlight'; target: string | null }
  | { do: 'closing'; show: boolean }
  /** Set the location hash (Learn tour: open a level and come back). */
  | { do: 'route'; hash: string }
  // Energy page
  /** Move the Energy time slider from `from` to `to` over `seconds` of demo time. */
  | { do: 'energySweep'; from: number; to: number; seconds: number }
  /** Open the flag with the most excess energy: select its machine and jump to its start. */
  | { do: 'energyTopFlag' }
  | { do: 'energyDelay'; machine: MachineId; minutes: number }
  | { do: 'energySchedule' }
  // What-If Lab
  | { do: 'labSpeed'; speed: Speed }
  | { do: 'labBreak'; machine: MachineId; fault: FaultType | 'stop' }
  | { do: 'labRepair'; machine: MachineId }
  | { do: 'labCompare'; hours: number }
  | { do: 'end' };

export interface DemoStep {
  at: number;
  run: DemoAction;
}

export interface DemoScript {
  id: DemoId;
  /** Short page name shown in the demo bar. */
  label: string;
  seconds: number;
  steps: readonly DemoStep[];
  /** Energy tour: the run it analyses (loaded by its baseline). */
  energyRun?: EnergyScenario;
}

export const DEMO_SECONDS = 60;

export const DEMO_STEPS: readonly DemoStep[] = [
  // Intro and follow the product.
  { at: 0, run: { do: 'baseline' } },
  { at: 0, run: { do: 'camera', view: 'overview' } },
  { at: 0.2, run: { do: 'caption', text: 'Foretwin is a live twin of a simplified bottling plant: nine machines, 36 sensor channels. All data is simulated.' } },
  { at: 3, run: { do: 'follow', on: true } },
  { at: 3, run: { do: 'caption', text: 'Follow the product: mixed and chilled, then filled, capped, labelled and packed onto the pallet.' } },
  { at: 14.5, run: { do: 'follow', on: false } },

  // A gradual fault: the chiller's refrigerant leak.
  { at: 15, run: { do: 'click', target: 'scenario-chiller-failure', effect: { do: 'scenario', name: 'chiller-failure' } } },
  { at: 15.2, run: { do: 'caption', text: 'A gradual fault: the chiller is losing refrigerant. The run so far is replayed through the models.' } },
  { at: 16, run: { do: 'click', target: 'speed-5', effect: { do: 'speed', speed: 5 } } },
  { at: 16.5, run: { do: 'camera', view: 'prep' } },
  { at: 16.5, run: { do: 'select', machine: 'M3' } },
  { at: 18, run: { do: 'highlight', target: 'card-timeline' } },
  { at: 18, run: { do: 'captionFrom', gen: 'chiller-alert' } },
  { at: 25.5, run: { do: 'captionFrom', gen: 'chiller-effect' } },

  // A sudden fault and its cascade: the filler stops.
  { at: 30.5, run: { do: 'highlight', target: null } },
  { at: 31, run: { do: 'click', target: 'scenario-filler-stop', effect: { do: 'scenario', name: 'filler-stop' } } },
  { at: 31.2, run: { do: 'caption', text: 'A sudden fault: the filler’s carousel bearing seizes. Sudden stops cannot be predicted; watch what happens downstream and upstream.' } },
  { at: 31.5, run: { do: 'camera', view: 'line' } },
  { at: 31.5, run: { do: 'select', machine: 'M4' } },
  { at: 32, run: { do: 'highlight', target: 'card-events' } },
  { at: 38.5, run: { do: 'captionFrom', gen: 'cascade' } },

  // The root-cause card.
  { at: 44, run: { do: 'highlight', target: 'card-rootcause' } },
  { at: 44.2, run: { do: 'captionFrom', gen: 'rootcause' } },
  { at: 46.5, run: { do: 'click', target: 'rc-show', effect: { do: 'camera', view: 'M4' } } },

  // Closing card with the held-out numbers from metrics.json.
  { at: 51, run: { do: 'highlight', target: null } },
  { at: 51, run: { do: 'closing', show: true } },
  { at: 51, run: { do: 'caption', text: 'Measured on simulated held-out runs (test seeds never used in training). Advisory only: alerts never control a machine.' } },
  { at: 59.5, run: { do: 'end' } },
];

export const TWIN_DEMO: DemoScript = { id: 'twin', label: 'Live twin', seconds: DEMO_SECONDS, steps: DEMO_STEPS };
