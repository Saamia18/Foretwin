/** Camera view and X-ray state shared by the scene, minimap and controls. */
import { create } from 'zustand';
import { initialView, initialXray } from './params';
import type { ViewName } from './types';

interface SceneState {
  view: ViewName;
  /** Bumped on every focus() so re-focusing the same view flies again. */
  flyId: number;
  /** Jump instead of fly (initial URL view, reduced motion). */
  instant: boolean;
  xray: boolean;
  /** "Follow the bottle" camera glide in progress. */
  following: boolean;
  startFollow: () => void;
  stopFollow: () => void;
  focus: (view: ViewName, opts?: { instant?: boolean }) => void;
  setXray: (on: boolean) => void;
}

export const useSceneStore = create<SceneState>((set, get) => ({
  view: initialView(),
  flyId: 0,
  instant: true,
  xray: initialXray(),
  following: false,
  startFollow: () => set({ following: true }),
  // Hands back to the line view at the end (or when stopped).
  stopFollow: () => set({ following: false, view: 'line', flyId: get().flyId + 1, instant: false }),
  focus: (view, opts) => set({ view, following: false, flyId: get().flyId + 1, instant: opts?.instant ?? false }),
  setXray: (xray) => set({ xray }),
}));

/** Flies the camera to a named view. */
export function focus(view: ViewName): void {
  useSceneStore.getState().focus(view);
}

/** Where the camera looks (x, z on the slab) and its heading; published ~10x a second, outside React. */
export interface CameraMarker {
  x: number;
  z: number;
  /** Heading of the view direction on the slab, radians (0 = looking towards -z). */
  yaw: number;
}

const cameraListeners = new Set<(m: CameraMarker) => void>();

export function publishCamera(m: CameraMarker): void {
  for (const fn of cameraListeners) fn(m);
}

export function onCamera(fn: (m: CameraMarker) => void): () => void {
  cameraListeners.add(fn);
  return () => {
    cameraListeners.delete(fn);
  };
}
