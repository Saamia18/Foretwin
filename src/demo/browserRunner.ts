/**
 * Plays a demo tour in the browser: a requestAnimationFrame clock (stopped while paused or while
 * the tab is hidden) feeds runDue, and each action drives the real stores. The cursor glides to
 * the real button and clicks it; if the button is not on screen, the click's effect is applied
 * directly. Delayed work (cursor glide, click) runs on the demo clock, so pausing freezes it too.
 * stopDemo() at any time leaves the page in a clean state; leaving the page stops the tour.
 */
import { parseHash } from '../router';
import { useSceneStore } from '../three/sceneStore';
import { useLiveSim } from '../ui/liveSim';
import { useEnergy } from '../ui/pages/energy/energyStore';
import { useShell } from '../ui/shellStore';
import { caption } from './captions';
import { DEMO_IDLE, useDemo } from './demoStore';
import { runDue, type DemoEnv } from './engine';
import { pageCaption, pausePage, performPage, resumePage, setup, sweepAt, teardown } from './pageActions';
import { DEMO_SCRIPTS, routeOf } from './pageScripts';
import type { DemoAction, DemoId, DemoScript } from './script';

let raf = 0;
let script: DemoScript | null = null;
/** Demo time in seconds. */
let clock = 0;
let pending: { at: number; fn: () => void }[] = [];
let sweep: { action: Extract<DemoAction, { do: 'energySweep' }>; startedAt: number } | null = null;
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs fn after `ms` of demo time (not wall time: a paused demo holds it). */
function later(ms: number, fn: () => void) {
  pending.push({ at: clock + ms / 1000, fn });
}

function runPending() {
  const due = pending.filter((p) => p.at <= clock);
  if (!due.length) return;
  pending = pending.filter((p) => p.at > clock);
  for (const p of due) p.fn();
}

function findTarget(target: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-demo="${target}"]`)) if (el.offsetParent !== null) return el;
  return null;
}

function click(target: string, effect: DemoAction) {
  const el = findTarget(target);
  if (!el) {
    perform(effect);
    return;
  }
  el.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
  later(reduced() ? 0 : 350, () => {
    const r = el.getBoundingClientRect();
    useDemo.setState((s) => ({ cursor: { ...s.cursor, x: r.left + r.width / 2, y: r.top + r.height / 2, visible: true } }));
    later(reduced() ? 0 : 700, () => {
      useDemo.setState((s) => ({ cursor: { ...s.cursor, clicks: s.cursor.clicks + 1 } }));
      el.click();
    });
  });
}

function perform(a: DemoAction): void {
  if (performPage(a)) {
    if (a.do === 'energySweep') sweep = { action: a, startedAt: clock };
    return;
  }
  const sim = useLiveSim.getState();
  const scene = useSceneStore.getState();
  switch (a.do) {
    case 'baseline':
      return script ? setup(script) : undefined;
    case 'caption':
      return useDemo.setState({ caption: a.text });
    case 'captionFrom':
      return useDemo.setState({ caption: pageCaption(a.gen) ?? caption(a.gen, { events: sim.events, ml: sim.ml }) });
    case 'camera':
      return scene.focus(a.view);
    case 'follow':
      if (!a.on) return scene.following ? scene.stopFollow() : undefined;
      return reduced() ? scene.focus('line') : scene.startFollow();
    case 'scenario':
      sim.start(a.name);
      return sim.resume();
    case 'speed':
      return sim.setSpeed(a.speed);
    case 'select':
      return scene.select(a.machine);
    case 'click':
      return click(a.target, a.effect);
    case 'highlight':
      return useDemo.setState({ highlight: a.target });
    case 'closing':
      return useDemo.setState({ closing: a.show });
    case 'end':
      return stopDemo();
  }
}

const env: DemoEnv = { perform };

function onHashChange() {
  if (script && parseHash(window.location.hash) !== routeOf(script.id)) stopDemo();
}

export function startDemo(id: DemoId = 'twin'): void {
  stopDemo();
  const s = DEMO_SCRIPTS[id];
  script = s;
  clock = -1e-6;
  const route = routeOf(id);
  if (parseHash(window.location.hash || '#/') !== route) window.location.hash = route === 'twin' ? '#/' : `#/${route}`;
  useShell.setState({ demoMode: true });
  useDemo.setState({ ...DEMO_IDLE, active: true, id, label: s.label, seconds: s.seconds });
  let last = performance.now();
  let lastPublish = 0;
  const frame = (now: number) => {
    const dt = document.hidden || useDemo.getState().paused ? 0 : Math.min(250, now - last) / 1000;
    last = now;
    if (dt > 0) {
      const next = clock + dt;
      const prev = clock;
      clock = next;
      runDue(s.steps, prev, next, env);
      if (script !== s) return; // the tour ended inside runDue
      runPending();
      if (sweep) {
        const at = sweepAt(sweep.action, sweep.startedAt, clock);
        if (at === null) { useEnergy.getState().setAt(sweep.action.to); sweep = null; } else useEnergy.getState().setAt(at);
      }
    }
    if (!useDemo.getState().active) return;
    if (now - lastPublish > 100) {
      lastPublish = now;
      useDemo.setState({ t: Math.max(0, Math.min(s.seconds, clock)) });
    }
    if (clock >= s.seconds) return stopDemo();
    raf = requestAnimationFrame(frame);
  };
  // Give the page a moment to mount when the demo starts from another page.
  setTimeout(() => {
    if (script !== s) return;
    window.addEventListener('hashchange', onHashChange);
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }, 300);
}

/** Freezes the tour where it is: the demo clock, pending clicks and the page's simulator. */
export function pauseDemo(): void {
  const d = useDemo.getState();
  if (!d.active || d.paused || !script) return;
  useDemo.setState({ paused: true });
  pausePage(script);
}

export function resumeDemo(): void {
  const d = useDemo.getState();
  if (!d.active || !d.paused || !script) return;
  useDemo.setState({ paused: false });
  resumePage(script);
}

export const togglePauseDemo = () => (useDemo.getState().paused ? resumeDemo() : pauseDemo());

export function stopDemo(): void {
  const was = script;
  script = null;
  cancelAnimationFrame(raf);
  window.removeEventListener('hashchange', onHashChange);
  pending = [];
  sweep = null;
  useDemo.setState({ ...DEMO_IDLE });
  useShell.setState({ demoMode: false });
  if (was) teardown(was);
}
