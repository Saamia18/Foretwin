/**
 * Plays the demo timeline in the browser: a requestAnimationFrame clock (paused while the tab is
 * hidden) feeds runDue, and each action drives the real stores. The cursor glides to the real
 * button and clicks it; if the button is not on screen, the click's effect is applied directly.
 * stopDemo() at any time returns the twin to a clean baseline.
 */
import { useSceneStore } from '../three/sceneStore';
import { useLiveSim } from '../ui/liveSim';
import { useShell } from '../ui/shellStore';
import { caption } from './captions';
import { DEMO_IDLE, useDemo } from './demoStore';
import { runDue, type DemoEnv } from './engine';
import { DEMO_SECONDS, DEMO_STEPS, type DemoAction } from './script';

let raf = 0;
const timers = new Set<ReturnType<typeof setTimeout>>();
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function later(ms: number, fn: () => void) {
  const id = setTimeout(() => {
    timers.delete(id);
    fn();
  }, ms);
  timers.add(id);
}

/** The clean baseline: healthy plant at 1x, link up, camera on the overview, nothing open. */
function baseline() {
  const sim = useLiveSim.getState();
  sim.setLink(true);
  sim.setSpeed(1);
  sim.start('healthy');
  sim.resume();
  const scene = useSceneStore.getState();
  scene.closeCard();
  scene.focus('overview');
}

function findTarget(target: string): HTMLElement | null {
  const el = document.querySelector<HTMLElement>(`[data-demo="${target}"]`);
  return el && el.offsetParent !== null ? el : null;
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
  const sim = useLiveSim.getState();
  const scene = useSceneStore.getState();
  switch (a.do) {
    case 'baseline':
      return baseline();
    case 'caption':
      return useDemo.setState({ caption: a.text });
    case 'captionFrom':
      return useDemo.setState({ caption: caption(a.gen, { events: sim.events, ml: sim.ml }) });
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

export function startDemo(): void {
  stopDemo();
  if (!/^#\/?(\?|$)/.test(window.location.hash || '#/')) window.location.hash = '#/';
  useShell.setState({ demoMode: true });
  useDemo.setState({ ...DEMO_IDLE, active: true });
  let t = -1e-6;
  let last = performance.now();
  let lastPublish = 0;
  const frame = (now: number) => {
    const dt = document.hidden ? 0 : Math.min(250, now - last) / 1000;
    last = now;
    const next = t + dt;
    runDue(DEMO_STEPS, t, next, env);
    t = next;
    if (!useDemo.getState().active) return;
    if (now - lastPublish > 100) {
      lastPublish = now;
      useDemo.setState({ t: Math.min(DEMO_SECONDS, t) });
    }
    if (t >= DEMO_SECONDS) return stopDemo();
    raf = requestAnimationFrame(frame);
  };
  // Give the Twin page a moment to mount when the demo starts from another page.
  later(300, () => {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  });
}

export function stopDemo(): void {
  const wasActive = useDemo.getState().active;
  cancelAnimationFrame(raf);
  for (const id of timers) clearTimeout(id);
  timers.clear();
  useDemo.setState({ ...DEMO_IDLE });
  useShell.setState({ demoMode: false });
  if (wasActive) {
    if (useSceneStore.getState().following) useSceneStore.getState().stopFollow();
    baseline();
  }
}
