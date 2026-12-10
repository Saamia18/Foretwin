/** Remembers that the tour was completed or skipped. Storage can be unavailable (private mode, blocked). */
export const TOUR_KEY = 'foretwin.tour';

export function tourDone(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): boolean {
  try { return storage?.getItem(TOUR_KEY) === 'done'; } catch { return false; }
}

export function markTourDone(storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage): void {
  try { storage?.setItem(TOUR_KEY, 'done'); } catch { /* not remembered; the tour may show again */ }
}
