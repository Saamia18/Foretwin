/** Trail map: which nodes are done, available, locked or coming soon. Pure. */
import { LEVELS } from './levels';

export type NodeStatus = 'done' | 'available' | 'locked' | 'soon';

/** Levels with content. The rest show as "coming soon". */
export const BUILT_LEVELS = [1, 2, 3, 4, 5, 6] as const;
/** A built level opens once the previous built level is done. */
const PREREQ: Record<number, number | null> = { 1: null, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5 };

export interface TrailNode { n: number; title: string; status: NodeStatus; note: string }

export function trailNodes(completed: readonly number[]): TrailNode[] {
  return LEVELS.map(({ n, title }) => {
    if (!(BUILT_LEVELS as readonly number[]).includes(n)) return { n, title, status: 'soon', note: 'Coming soon' };
    if (completed.includes(n)) return { n, title, status: 'done', note: 'Completed' };
    const pre = PREREQ[n] ?? null;
    if (pre !== null && !completed.includes(pre)) return { n, title, status: 'locked', note: `Complete Level ${pre} first` };
    return { n, title, status: 'available', note: 'Available' };
  });
}

export function isOpen(n: number, completed: readonly number[]): boolean {
  const node = trailNodes(completed).find((x) => x.n === n);
  return node?.status === 'available' || node?.status === 'done';
}
