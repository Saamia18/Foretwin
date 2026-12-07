import { CircleCheck, Eye, OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react';

export type StatusLevel = 'normal' | 'watch' | 'warning' | 'critical';

export interface StatusStyle {
  label: string;
  icon: LucideIcon;
  /** Badge classes: tint background, text-safe ink, border. */
  badge: string;
  /** Icon colour. */
  iconClass: string;
  /** Solid hue for dots, LEDs and accents. */
  dot: string;
}

/** Every status carries an icon and a text label as well as a colour. */
export const STATUS: Record<StatusLevel, StatusStyle> = {
  normal: {
    label: 'Normal',
    icon: CircleCheck,
    badge: 'bg-ok-tint text-ok-ink border-ok/40',
    iconClass: 'text-ok-ink',
    dot: 'bg-ok',
  },
  watch: {
    label: 'Watch',
    icon: Eye,
    badge: 'bg-panel text-warn-ink border-warn/70 border-dashed',
    iconClass: 'text-warn-ink',
    dot: 'bg-warn',
  },
  warning: {
    label: 'Warning',
    icon: TriangleAlert,
    badge: 'bg-warn-tint text-warn-ink border-warn/60',
    iconClass: 'text-warn-ink',
    dot: 'bg-warn',
  },
  critical: {
    label: 'Critical',
    icon: OctagonAlert,
    badge: 'bg-crit-tint text-crit-ink border-crit/50',
    iconClass: 'text-crit-ink',
    dot: 'bg-crit',
  },
};
