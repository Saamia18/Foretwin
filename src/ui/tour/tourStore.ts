/** Coach tour state. Never runs alongside Demo Mode. */
import { create } from 'zustand';
import { useDemo } from '../../demo/demoStore';
import { firstStep, move, TOUR_STEPS } from '../../tour/steps';
import { markTourDone } from '../../tour/storage';
import { findTarget } from '../overlay/useTrackRect';
import { useShell } from '../shellStore';

interface TourState { active: boolean; index: number }
export const useTour = create<TourState>(() => ({ active: false, index: 0 }));

export const hasTarget = (t: string) => findTarget('data-tour', t) !== null;
export const demoRunning = () => useDemo.getState().active || useShell.getState().demoMode;

/** Starts the tour on the current page; false if Demo Mode is running or no step has a target here. */
export function startTour(): boolean {
  if (demoRunning()) return false;
  const i = firstStep(TOUR_STEPS, hasTarget);
  if (i === null) return false;
  useTour.setState({ active: true, index: i });
  return true;
}

/** Ends the tour and remembers it (finished, skipped or left). */
export function endTour(): void {
  if (!useTour.getState().active) return;
  useTour.setState({ active: false });
  markTourDone();
}

/** Closes the tour without remembering it, so a first visit cut short by Demo Mode can show it again. */
export const closeTour = () => useTour.setState({ active: false });

function step(dir: 1 | -1) {
  const { active, index } = useTour.getState();
  if (!active) return;
  const m = move(TOUR_STEPS, index, dir, hasTarget);
  if (m.kind === 'go') useTour.setState({ index: m.index });
  else if (m.kind === 'finish') endTour();
}
export const tourNext = () => step(1);
export const tourBack = () => step(-1);
