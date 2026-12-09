/** What the demo overlay shows: caption, progress, cursor, highlight and the closing card. */
import { create } from 'zustand';

export interface DemoCursor {
  x: number;
  y: number;
  visible: boolean;
  /** Bumped on every click, to replay the click pulse. */
  clicks: number;
}

interface DemoState {
  active: boolean;
  /** Seconds into the tour (published about 10 times a second). */
  t: number;
  caption: string;
  highlight: string | null;
  closing: boolean;
  cursor: DemoCursor;
}

export const DEMO_IDLE: DemoState = {
  active: false, t: 0, caption: '', highlight: null, closing: false,
  cursor: { x: 0, y: 0, visible: false, clicks: 0 },
};

export const useDemo = create<DemoState>(() => ({ ...DEMO_IDLE }));
