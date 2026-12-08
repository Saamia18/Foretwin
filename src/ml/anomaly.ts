/**
 * Isolation Forest inference for the model exported by ml/export_models.py (public/models/anomaly.json).
 * Follows scikit-learn's IsolationForest._compute_score_samples: the path length of a sample in a tree is
 * the depth of the leaf it reaches plus c(n_node_samples) of that leaf, and the score is
 * s = 2^(-mean path length / c(max_samples)) (Liu, Ting and Zhou 2008). 0 to 1, higher = more anomalous.
 * scikit-learn trees compare float32 inputs, so inputs are rounded with Math.fround first.
 */

export interface IsoTree {
  feature: number[];
  threshold: number[];
  left: number[];
  right: number[];
  n_node_samples: number[];
}

export interface AnomalyModel {
  features: string[];
  max_samples: number;
  threshold: number;
  trees: IsoTree[];
}

const EULER_GAMMA = 0.5772156649015329;

/** Average path length of an unsuccessful BST search over n points: c(n) in the paper; 0 for n <= 1, 1 for n = 2. */
export function averagePathLength(n: number): number {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  return 2 * (Math.log(n - 1) + EULER_GAMMA) - (2 * (n - 1)) / n;
}

/** Path length of x in one tree: edges from the root to the leaf, plus c(leaf size). */
export function pathLength(tree: IsoTree, x: readonly number[]): number {
  let node = 0;
  let depth = 0;
  while (tree.left[node]! !== -1) {
    node = Math.fround(x[tree.feature[node]!]!) <= tree.threshold[node]! ? tree.left[node]! : tree.right[node]!;
    depth++;
  }
  return depth + averagePathLength(tree.n_node_samples[node]!);
}

export function anomalyScore(model: AnomalyModel, x: readonly number[]): number {
  let total = 0;
  for (const t of model.trees) total += pathLength(t, x);
  const mean = total / model.trees.length;
  return 2 ** (-mean / averagePathLength(model.max_samples));
}
