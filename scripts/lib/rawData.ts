/** Reads the raw simulator CSVs written by gen:data (ml/data/<split>.csv or <split>.partN.csv). */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { MACHINE_IDS, type MachineId, type Reading } from '../../src/sim/types';

export const DATA = join('ml', 'data');

export interface RawSample extends Reading {
  t: number;
  state: string;
  faultType: string;
  ttf: string;
  runState: string;
  cause: string;
}

export interface RunInfo {
  runId: string;
  seed: number;
  kind: string;
  machine: string;
  machineType: string;
  faultType: string;
  mode: string;
  onset: string;
  failAt: string;
  /** Free-text run detail, e.g. "stop 185-227". */
  detail: string;
}

export interface RawRun extends RunInfo {
  series: Record<MachineId, RawSample[]>;
}

function splitFiles(split: string): string[] {
  const files = readdirSync(DATA)
    .filter((f) => f === `${split}.csv` || (f.startsWith(`${split}.part`) && f.endsWith('.csv')))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!files.length) throw new Error(`No raw data for "${split}" in ${DATA}. Run: npm run gen:data`);
  return files.map((f) => join(DATA, f));
}

const num = (s: string) => (s === '' ? NaN : Number(s));

export function readRuns(split: string): RawRun[] {
  const infoFile = join(DATA, `${split}_runs.csv`);
  if (!existsSync(infoFile)) throw new Error(`Missing ${infoFile}. Run: npm run gen:data`);
  const runs = new Map<string, RawRun>();
  const infoLines = readFileSync(infoFile, 'utf8').trim().split(/\r?\n/).slice(1);
  for (const line of infoLines) {
    const c = line.split(',');
    runs.set(c[0]!, {
      runId: c[0]!, seed: Number(c[1]), kind: c[2]!, machine: c[3]!, machineType: c[4]!, faultType: c[5]!, mode: c[6]!,
      onset: c[8]!, failAt: c[9]!, detail: c.slice(10).join(','),
      series: Object.fromEntries(MACHINE_IDS.map((m) => [m, []])) as unknown as Record<MachineId, RawSample[]>,
    });
  }
  for (const file of splitFiles(split)) {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]!;
      if (!line) continue;
      // run_id,seed,t,machine,temp,vib,press,energy,load,state,fault_type,ttf,run_state,throughput,buffer_in_pct,cause_machine
      const c = line.split(',');
      const run = runs.get(c[0]!);
      if (!run) throw new Error(`${file}: run ${c[0]} not in ${infoFile}`);
      run.series[c[3] as MachineId].push({
        t: Number(c[2]), temp: num(c[4]!), vib: num(c[5]!), press: num(c[6]!), energy: num(c[7]!), load: num(c[8]!),
        state: c[9]!, faultType: c[10]!, ttf: c[11]!, runState: c[12]!, cause: c[15] ?? '',
      });
    }
  }
  return [...runs.values()];
}
