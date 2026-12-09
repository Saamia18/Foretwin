/** The exported models the live twin runs (public/models, written by `npm run ml`). */
import type { AnomalyModel } from './anomaly';
import type { RiskModel } from './risk';

export interface FeatureSpec {
  names: string[];
  window: number;
  stride: number;
  /** Per machine: healthy mean and std of every feature (names order). */
  healthy_baseline: Record<string, { mean: number[]; std: number[]; n: number }>;
}

export interface MlModels {
  anomaly: AnomalyModel;
  risk: RiskModel;
  features: FeatureSpec;
}

/** Fetches the three model files; null if any is missing (show "Model not trained yet"). */
export async function fetchModels(base: string): Promise<MlModels | null> {
  try {
    const get = async <T,>(f: string): Promise<T> => {
      const r = await fetch(`${base}models/${f}`);
      if (!r.ok) throw new Error(`${f}: ${r.status}`);
      return (await r.json()) as T;
    };
    const [anomaly, risk, features] = await Promise.all([get<AnomalyModel>('anomaly.json'), get<RiskModel>('risk.json'), get<FeatureSpec>('features.json')]);
    return features.healthy_baseline ? { anomaly, risk, features } : null;
  } catch {
    return null;
  }
}
