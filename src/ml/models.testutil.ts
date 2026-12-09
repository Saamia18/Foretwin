/** Loads the exported models for tests; null when `npm run ml` has not been run (tests then skip). */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MlModels } from './models';

export function loadModelsForTest(): MlModels | null {
  const p = (f: string) => join(process.cwd(), 'public', 'models', f);
  if (!['anomaly.json', 'risk.json', 'features.json'].every((f) => existsSync(p(f)))) return null;
  const rd = (f: string) => JSON.parse(readFileSync(p(f), 'utf8'));
  const features = rd('features.json');
  return features.healthy_baseline ? { anomaly: rd('anomaly.json'), risk: rd('risk.json'), features } : null;
}
