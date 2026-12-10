/** Training-mode levels: the full list (for the trail map) and the levels with content. */
import type { LevelDef } from '../steps';
import { LEVEL_1 } from './level1';
import { LEVEL_2 } from './level2';
import { LEVEL_3 } from './level3';
import { LEVEL_4 } from './level4';
import { LEVEL_5 } from './level5';
import { LEVEL_6 } from './level6';

export const LEVELS = [
  { n: 1, title: 'Meet the Twin' },
  { n: 2, title: 'Clean the Signal' },
  { n: 3, title: 'Spot the Anomaly' },
  { n: 4, title: 'Predict the Failure' },
  { n: 5, title: 'Energy Detective' },
  { n: 6, title: 'Trace the Cascade' },
] as const;

export const LEVEL_DEFS: Record<number, LevelDef> = { 1: LEVEL_1, 2: LEVEL_2, 3: LEVEL_3, 4: LEVEL_4, 5: LEVEL_5, 6: LEVEL_6 };
