import { Boxes, BrainCircuit, FlaskConical, GraduationCap, Info, Zap, type LucideIcon } from 'lucide-react';
import type { Route } from '../../router';

export interface NavItem {
  route: Route;
  label: string;
  /** Shorter label for the phone tab bar. */
  short: string;
  icon: LucideIcon;
}

/** Main navigation. The kit route is reachable by URL only. */
export const NAV: readonly NavItem[] = [
  { route: 'twin', label: 'Twin', short: 'Twin', icon: Boxes },
  { route: 'learn', label: 'Learn', short: 'Learn', icon: GraduationCap },
  { route: 'energy', label: 'Energy', short: 'Energy', icon: Zap },
  { route: 'lab', label: 'What-If Lab', short: 'Lab', icon: FlaskConical },
  { route: 'model', label: 'Model', short: 'Model', icon: BrainCircuit },
  { route: 'about', label: 'About', short: 'About', icon: Info },
];
