/**
 * The 60-second Demo Mode tour, as data: a list of {at, run} steps (seconds of real time).
 * Every scenario is a named simulator scenario; captions that describe what happened are
 * generated from the live run (captions.ts), never written here as claims.
 */
import type { Speed } from '../sim/clock';
import type { ScenarioName } from '../sim/scenario';
import type { MachineId } from '../sim/types';
import type { ViewName } from '../three/types';

export type CaptionGen = 'chiller-alert' | 'chiller-effect' | 'cascade' | 'rootcause';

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
  | { do: 'end' };

export interface DemoStep {
  at: number;
  run: DemoAction;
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
