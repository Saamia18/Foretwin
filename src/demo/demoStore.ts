/** What the demo overlay shows: caption, progress, cursor, highlight and the closing card. */
import { create } from 'zustand';
import type { DemoId } from './script';

export interface DemoCursor {
  x: number;
  y: number;
  visible: boolean;
  /** Bumped on every click, to replay the click pulse. */
  clicks: number;
}

interface DemoState {
  active: boolean;
  /** Which page's tour is playing, its bar label and its length in seconds. */
  id: DemoId;
  label: string;
  seconds: number;
  /** The demo clock, captions and the page's simulator are frozen. */
  paused: boolean;
  /** Seconds into the tour (published about 10 times a second). */
  t: number;
  caption: string;
  highlight: string | null;
  closing: boolean;
  cursor: DemoCursor;
}

export const DEMO_IDLE: DemoState = {
  active: false, id: 'twin', label: '', seconds: 60, paused: false, t: 0, caption: '', highlight: null, closing: false,
  cursor: { x: 0, y: 0, visible: false, clicks: 0 },
};

export const useDemo = create<DemoState>(() => ({ ...DEMO_IDLE }));
