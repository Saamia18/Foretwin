/**
 * The Web Audio engine: one AudioContext, created and resumed on the first user gesture.
 * Graph: voices -> buses (ambient, plant, ui, alarm) -> master gain -> soft limiter -> speakers.
 * Everything is synthesised; there are no audio files. Every call is a no-op until unlocked,
 * and in environments without Web Audio (tests, old browsers).
 */
import { clampGain, volumeToGain } from './mix';
import { useSound } from './settings';

export interface Buses {
  ctx: AudioContext;
  ambient: GainNode;
  plant: GainNode;
  ui: GainNode;
  alarm: GainNode;
  /** Pink-ish noise, 2 s, shared by every noise source. */
  noise: AudioBuffer;
}

let buses: Buses | null = null;
let master: GainNode | null = null;
let hidden = false;

const FADE = 0.4;

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  // Paul Kellet's economy pink filter: softer than white noise, no hiss.
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
  }
  return buf;
}

function targetMaster(): number {
  const s = useSound.getState();
  return s.on && !hidden ? volumeToGain(s.volume) : 0;
}

function applySettings() {
  if (!buses || !master) return;
  const t = buses.ctx.currentTime;
  master.gain.setTargetAtTime(targetMaster(), t, FADE / 3);
  buses.alarm.gain.setTargetAtTime(useSound.getState().alarmsOn ? 1 : 0, t, 0.05);
}

function build(): Buses | null {
  const Ctor = typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  if (!Ctor) return null;
  const ctx = new Ctor({ latencyHint: 'interactive' });
  master = ctx.createGain();
  master.gain.value = 0;
  // Safety limiter: nothing reaches the speakers hot enough to clip.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  master.connect(limiter).connect(ctx.destination);
  const bus = (g: number) => {
    const n = ctx.createGain();
    n.gain.value = g;
    n.connect(master!);
    return n;
  };
  return { ctx, ambient: bus(1), plant: bus(1), ui: bus(1), alarm: bus(1), noise: makeNoise(ctx) };
}

/** Creates or resumes the context. Call from a user gesture. */
export function unlock(): void {
  if (!buses) {
    buses = build();
    // Re-apply the master level whenever the browser starts or stops the context (resume, interruptions).
    buses?.ctx.addEventListener('statechange', applySettings);
  }
  if (!buses) {
    // No Web Audio: mark the gesture anyway so the "Tap to enable sound" hint goes away.
    if (typeof window !== 'undefined') useSound.getState().markUnlocked();
    return;
  }
  const ctx = buses.ctx;
  // "interrupted" is Safari's state after a phone call or another app took the audio session.
  if (ctx.state !== 'running') {
    void ctx.resume().then(() => { if (ctx.state === 'running') useSound.getState().markUnlocked(); applySettings(); }, () => {});
  } else {
    useSound.getState().markUnlocked();
  }
  applySettings();
}

/** True while the context exists and is running. */
export const isRunning = (): boolean => buses?.ctx.state === 'running';

/** The live graph, or null until unlocked and running. */
export function audio(): Buses | null {
  return buses && buses.ctx.state === 'running' ? buses : null;
}

/** A gain node that starts at 0 and ramps to `g` (clamped), connected to `dest`. */
export function fadeIn(dest: AudioNode, g: number, seconds: number): GainNode {
  const ctx = dest.context as AudioContext;
  const n = ctx.createGain();
  n.gain.setValueAtTime(0, ctx.currentTime);
  n.gain.linearRampToValueAtTime(clampGain(g), ctx.currentTime + seconds);
  n.connect(dest);
  return n;
}

let installed = false;

/**
 * Browsers only allow audio to start inside certain gestures (click, keydown, touchend, mouse
 * pointerdown; a touch pointerdown does not count). So every one of them retries the unlock
 * until the context is running, and again whenever the browser suspends it later.
 */
const GESTURES = ['pointerdown', 'pointerup', 'click', 'touchend', 'keydown'] as const;

/** Unlock on a gesture, follow settings, and fade out while the tab is hidden. */
export function installAudio(): () => void {
  if (installed || typeof window === 'undefined') return () => {};
  installed = true;
  const onGesture = () => { if (!isRunning()) unlock(); };
  for (const g of GESTURES) window.addEventListener(g, onGesture, true);
  const onVis = () => {
    hidden = document.visibilityState === 'hidden';
    applySettings();
  };
  document.addEventListener('visibilitychange', onVis);
  const unsub = useSound.subscribe(applySettings);
  return () => {
    installed = false;
    for (const g of GESTURES) window.removeEventListener(g, onGesture, true);
    document.removeEventListener('visibilitychange', onVis);
    unsub();
  };
}
