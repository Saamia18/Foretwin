/** Camera view and X-ray state shared by the scene, minimap and controls. */
import { create } from 'zustand';
import { initialView, initialXray, initialXrayAll } from './params';
import { MACHINE_IDS, type MachineId } from '../sim/types';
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
  /** X-ray every machine at once (otherwise only the selected one). */
  xrayAll: boolean;
  setXrayAll: (on: boolean) => void;
  /** Machine shown in the side panel's detail card. */
  selected: MachineId;
  /** Machine whose action card is open over the scene, if any. */
  card: MachineId | null;
  /** Select a machine; `card` opens its action card over the scene, `fly` moves the camera to it. */
  select: (id: MachineId, opts?: { card?: boolean; fly?: boolean }) => void;
  closeCard: () => void;
}

const isMachine = (v: ViewName): v is MachineId => (MACHINE_IDS as readonly string[]).includes(v);

export const useSceneStore = create<SceneState>((set, get) => ({
  view: initialView(),
  flyId: 0,
  instant: true,
  xray: initialXray(),
  following: false,
  startFollow: () => set({ following: true }),
  // Hands back to the line view at the end (or when stopped).
  stopFollow: () => set({ following: false, view: 'line', flyId: get().flyId + 1, instant: false }),
  // Flying to a machine also selects it, so the side panel and X-ray follow the camera.
  focus: (view, opts) =>
    set({ view, following: false, flyId: get().flyId + 1, instant: opts?.instant ?? false, ...(isMachine(view) ? { selected: view } : {}) }),
  setXray: (xray) => set({ xray }),
  xrayAll: initialXrayAll(),
  setXrayAll: (xrayAll) => set({ xrayAll }),
  selected: ((v) => (isMachine(v) ? v : 'M4'))(initialView()),
  card: null,
  select: (id, opts) => {
    set({ selected: id, ...(opts?.card ? { card: id } : {}) });
    if (opts?.fly) get().focus(id);
  },
  closeCard: () => set({ card: null }),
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
