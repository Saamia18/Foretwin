/**
 * Random forest inference for public/models/risk.json: P(failure within the horizon) is the mean
 * of the leaf probabilities across trees, as in scikit-learn's predict_proba. float32 comparison as in anomaly.ts.
 */

export interface RiskTree {
  feature: number[];
  threshold: number[];
  left: number[];
  right: number[];
  /** P(class 1) at each node; only leaf values are used. */
  prob: number[];
}

export interface RiskModel {
  features: string[];
  horizon: number;
  trees: RiskTree[];
}

export function leafProbability(tree: RiskTree, x: readonly number[]): number {
  let node = 0;
  while (tree.left[node]! !== -1) {
    node = Math.fround(x[tree.feature[node]!]!) <= tree.threshold[node]! ? tree.left[node]! : tree.right[node]!;
  }
  return tree.prob[node]!;
}

export function failureRisk(model: RiskModel, x: readonly number[]): number {
  let total = 0;
  for (const t of model.trees) total += leafProbability(t, x);
  return total / model.trees.length;
}
