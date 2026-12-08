/**
 * Browser store for the live simulator. A requestAnimationFrame loop feeds real elapsed time to
 * the pure core (liveCore.ts); the store publishes only when a new sample is due (1 per second at
 * 1x), never per frame. API: start(name), pause(), resume(), setSpeed(1 | 5 | 30), reset(name?).
 */
import { create } from 'zustand';
import type { Speed } from '../sim/clock';
import type { ScenarioName } from '../sim/scenario';
import { createCore, pauseCore, speedCore, tickCore, toSceneData, type LiveCore, type LiveScene } from './liveCore';

interface LiveState {
  core: LiveCore;
  scene: LiveScene;
  paused: boolean;
  speed: Speed;
  start: (name: ScenarioName) => void;
  pause: () => void;
  resume: () => void;
  setSpeed: (speed: Speed) => void;
  /** Restart the current scenario (or another one) from its start sample. */
  reset: (name?: ScenarioName) => void;
}

const initial = createCore('healthy');

export const useLiveSim = create<LiveState>((set, get) => ({
  core: initial,
  scene: toSceneData(initial.last),
  paused: false,
  speed: 1,
  start: (name) => get().reset(name),
  pause: () => set((s) => ({ core: pauseCore(s.core, true), paused: true })),
  resume: () => set((s) => ({ core: pauseCore(s.core, false), paused: false })),
  setSpeed: (speed) => set((s) => ({ core: speedCore(s.core, speed), speed })),
  reset: (name) => {
    const { core, speed, paused } = get();
    const next = pauseCore(createCore(name ?? core.name, core.seed, speed), paused);
    set({ core: next, scene: toSceneData(next.last) });
  },
}));

/** Debug snapshot for the QA scripts (demo mode only): run states and edge fills. */
function publishDebug(scene: LiveScene, name: string) {
  (window as unknown as { __foretwin?: unknown }).__foretwin = {
    scenario: name,
    t: scene.plant.t,
    runState: Object.fromEntries(Object.entries(scene.machines).map(([k, v]) => [k, v.runState])),
    fill: Object.fromEntries(Object.entries(scene.edges).map(([k, v]) => [k, v.fill])),
  };
}

/** Starts the rAF loop; returns a stop function. One loop at a time. */
export function runLiveLoop(opts: { debug?: boolean } = {}): () => void {
  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    const elapsed = now - last;
    last = now;
    const s = useLiveSim.getState();
    const next = tickCore(s.core, document.hidden ? 0 : elapsed);
    if (next !== s.core) {
      const sampled = next.last !== s.core.last;
      const scene = sampled ? toSceneData(next.last) : s.scene;
      useLiveSim.setState({ core: next, scene });
      if (sampled && opts.debug) publishDebug(scene, next.name);
    }
    raf = requestAnimationFrame(frame);
  };
  if (opts.debug) publishDebug(useLiveSim.getState().scene, useLiveSim.getState().core.name);
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
