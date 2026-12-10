/** Reads scene options from the URL: "#/?view=M3&xray&demo=states" (view: machine id, top, overview, prep, line, utilities) and "?fps". */
import { MACHINE_IDS } from '../sim/types';
import { ZONE_VIEWS, type ViewName } from './types';

function hashParams(): URLSearchParams {
  if (typeof window === 'undefined') return new URLSearchParams();
  return new URLSearchParams(window.location.hash.split('?')[1] ?? '');
}

export function initialView(): ViewName {
  const v = hashParams().get('view');
  if (!v) return 'overview';
  if (v === 'top' || v === 'overview' || v in ZONE_VIEWS || (MACHINE_IDS as readonly string[]).includes(v)) return v as ViewName;
  return 'overview';
}

export function initialXray(): boolean {
  return hashParams().has('xray');
}

/** "&xray=all" x-rays every machine at once instead of only the selected one. */
export function initialXrayAll(): boolean {
  return hashParams().get('xray') === 'all';
}

export function demoMode(): string | null {
  return hashParams().get('demo');
}

export function fpsEnabled(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('fps');
}
