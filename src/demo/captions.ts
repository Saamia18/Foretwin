/**
 * Demo captions generated from what the live run actually produced: the event log, the monitor's
 * alert timeline and the root-cause ranking. Nothing here asserts an outcome in advance; if the
 * plain alarm fired first, the caption says so; if nothing has happened yet, it says that.
 */
import { MACHINES } from '../sim/config';
import type { MachineId } from '../sim/types';
import type { LogEvent } from '../ui/live/events';
import { simClock } from '../ui/live/labels';
import type { LiveMl } from '../ui/live/mlBridge';
import type { CaptionGen } from './script';

export interface CaptionCtx {
  events: readonly LogEvent[];
  ml: LiveMl;
}

const lower = (id: MachineId) => MACHINES[id].name.toLowerCase();
const shortName = (id: MachineId) => MACHINES[id].short.toLowerCase();

function list(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function firstEvent(events: readonly LogEvent[], machine: MachineId, match: RegExp): LogEvent | undefined {
  return events.find((e) => e.machine === machine && match.test(e.text));
}

function chillerAlert({ ml }: CaptionCtx): string {
  const tl = ml.timeline;
  if (ml.status !== 'ready' || !tl || tl.machine !== 'M3') return 'The models are not loaded, so there are no alerts to show.';
  const why = ml.machines?.M3.explanation[0]?.text.replace(/ \(.*\)$/, '').toLowerCase();
  const signal = why ? ` The strongest signal: ${why}.` : '';
  const { alert, plain, watch } = tl;
  if (alert !== null && plain !== null) {
    if (alert < plain) return `Foretwin raised a Warning on the chiller at ${simClock(alert)}, ${plain - alert} min before the plain alarm fired at ${simClock(plain)}.${signal}`;
    if (plain < alert) return `In this run the plain alarm fired first, at ${simClock(plain)}, ${alert - plain} min before Foretwin's Warning at ${simClock(alert)}.${signal}`;
    return `Foretwin and the plain alarm both fired on the chiller at ${simClock(alert)}.${signal}`;
  }
  if (alert !== null) return `Foretwin raised a Warning on the chiller at ${simClock(alert)}. The plain alarm has not fired.${signal}`;
  if (plain !== null) return `In this run the plain alarm fired first, at ${simClock(plain)}. Foretwin has not raised a Warning yet.${signal}`;
  if (watch !== null) return `Foretwin has been watching the chiller since ${simClock(watch)}, with no Warning yet. The plain alarm has not fired.${signal}`;
  return 'No alert on the chiller yet in this run, from Foretwin or the plain alarm.';
}

function chillerEffect({ ml, events }: CaptionCtx): string {
  const tl = ml.timeline;
  if (!tl || tl.machine !== 'M3') return chillerAlert({ ml, events });
  if (tl.stopped === null) return `The chiller is still running at ${simClock(tl.now)}.`;
  const warned = tl.alert !== null ? `, ${tl.stopped - tl.alert} min after Foretwin's Warning` : ', with no Warning from Foretwin before it';
  const plain = tl.plain !== null ? `; the plain alarm had fired ${tl.stopped - tl.plain} min before` : '; the plain alarm did not fire before it';
  const hold = firstEvent(events, 'M4', /tripped/);
  const then = hold ? ` The filler went into a quality hold at ${simClock(hold.t)} as the product warmed.` : ' The filler has not tripped yet.';
  return `The chiller stopped at ${simClock(tl.stopped)}${warned}${plain}.${then}`;
}

function cascade({ events }: CaptionCtx): string {
  const stop = firstEvent(events, 'M4', /failed|tripped/);
  if (!stop) return 'The filler has not stopped yet in this run.';
  const starved = (['M5', 'M6', 'M7'] as MachineId[]).filter((m) => firstEvent(events, m, / starved/));
  const blocked = (['M2'] as MachineId[]).filter((m) => firstEvent(events, m, / blocked/));
  const tank = firstEvent(events, 'M1', / blocked/);
  const parts: string[] = [];
  if (starved.length) parts.push(`the ${list(starved.map(shortName))} starved`);
  if (blocked.length) parts.push(`the ${list(blocked.map(shortName))} blocked`);
  if (tank) parts.push(`the mixer tank filled by ${simClock(tank.t)}`);
  if (!parts.length) return `The filler stopped at ${simClock(stop.t)}. Nothing else has stopped yet.`;
  return `The filler stopped at ${simClock(stop.t)}. Then ${list(parts)}, all from the event log.`;
}

function rootcause({ ml }: CaptionCtx): string {
  const rc = ml.rc;
  if (ml.status !== 'ready' || !rc?.incident || !rc.root) return 'No incident for the root-cause card to rank right now.';
  return `Likely root cause: ${rc.root} ${lower(rc.root)}. ${rc.chain}`;
}

export function caption(gen: CaptionGen, ctx: CaptionCtx): string {
  switch (gen) {
    case 'chiller-alert':
      return chillerAlert(ctx);
    case 'chiller-effect':
      return chillerEffect(ctx);
    case 'cascade':
      return cascade(ctx);
    case 'rootcause':
      return rootcause(ctx);
    default:
      return ''; // Energy and Lab captions: pageCaptions.ts.
  }
}
