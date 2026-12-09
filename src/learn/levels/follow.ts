/** Level 1: follow the product from the mixer to the pallet by selecting each stage in order. Pure. */
import { MATERIAL_CHAIN } from '../../sim/graph';
import type { MachineId } from '../../sim/types';

/** The product's path, read from the material edges in sim/graph.ts: M1, M2, M4, M5, M6, M7. */
export const PRODUCT_PATH: readonly MachineId[] = MATERIAL_CHAIN;

export interface FollowState { next: number; wrong: MachineId | null }
export const FOLLOW_START: FollowState = { next: 0, wrong: null };

export function followSelect(s: FollowState, id: MachineId): FollowState {
  if (s.next >= PRODUCT_PATH.length) return s;
  if (PRODUCT_PATH[s.next] === id) return { next: s.next + 1, wrong: null };
  // Re-selecting a stage already passed is not a mistake.
  if (PRODUCT_PATH.slice(0, s.next).includes(id)) return { ...s, wrong: null };
  return { ...s, wrong: id };
}

export const followDone = (s: FollowState) => s.next >= PRODUCT_PATH.length;
