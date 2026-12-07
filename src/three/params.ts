/** Reads scene options from the URL: "#/?view=M3&xray&demo=states" and "?fps". */
import { MACHINE_IDS, type MachineId } from '../sim/types';
import type { ViewName } from './types';

function hashParams(): URLSearchParams {
  if (typeof window === 'undefined') return new URLSearchParams();
  return new URLSearchParams(window.location.hash.split('?')[1] ?? '');
}

export function initialView(): ViewName {
  const v = hashParams().get('view');
  if (v === 'top' || v === 'overview') return v;
  return v && (MACHINE_IDS as readonly string[]).includes(v) ? (v as MachineId) : 'overview';
}

export function initialXray(): boolean {
  return hashParams().has('xray');
}

export function demoMode(): string | null {
  return hashParams().get('demo');
}

export function fpsEnabled(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('fps');
}
