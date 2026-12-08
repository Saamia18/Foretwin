/**
 * Isolation Forest inference for the model exported by ml/export_models.py (public/models/anomaly.json).
 * Follows scikit-learn's IsolationForest._compute_score_samples: the path length of a sample in a tree is
 * the depth of the leaf it reaches plus c(n_node_samples) of that leaf, and the score is
 * s = 2^(-mean path length / c(max_samples)) (Liu, Ting and Zhou 2008). 0 to 1, higher = more anomalous.
 * v2 uses two forests (running windows, and an idle check) with per-machine-type thresholds.
 * scikit-learn trees compare float32 inputs, so inputs are rounded with Math.fround first.
 */

export interface IsoTree {
  feature: number[];
  threshold: number[];
  left: number[];
  right: number[];
  n_node_samples: number[];
}

/** One Isolation Forest (tree features index the model's own feature subset). */
export interface IsoForest {
  max_samples: number;
  default_threshold: number;
  /** Alert threshold per machine type; default_threshold for types not listed. */
  thresholds: Partial<Record<string, number>>;
  trees: IsoTree[];
}

/** v2 export: a running forest and an idle-check forest over a subset of FEATURE_NAMES. */
export interface AnomalyModel {
  features: string[];
  /** model feature i = full feature vector [feature_index[i]] */
  feature_index: number[];
  /** Consecutive windows over threshold before an alert. */
  sustain: number;
  regimes: { running: IsoForest; idle: IsoForest };
}

export type Regime = keyof AnomalyModel['regimes'];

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

/** Score of one forest for a vector already in the forest's feature order. */
export function forestScore(forest: IsoForest, x: readonly number[]): number {
  let total = 0;
  for (const t of forest.trees) total += pathLength(t, x);
  const mean = total / forest.trees.length;
  return 2 ** (-mean / averagePathLength(forest.max_samples));
}

/** Score a full feature vector (FEATURE_NAMES order) with the given regime's forest. */
export function anomalyScore(model: AnomalyModel, x: readonly number[], regime: Regime): number {
  return forestScore(model.regimes[regime], model.feature_index.map((i) => x[i]!));
}

/**
 * Score one window: the running forest if the machine ran in every sample of the window, otherwise
 * the idle check. overThreshold is per window; raise an alert only after model.sustain in a row.
 */
export function scoreWindow(model: AnomalyModel, x: readonly number[], ranWholeWindow: boolean, machineType: string) {
  const regime: Regime = ranWholeWindow ? 'running' : 'idle';
  const forest = model.regimes[regime];
  const score = anomalyScore(model, x, regime);
  const threshold = forest.thresholds[machineType] ?? forest.default_threshold;
  return { regime, score, threshold, overThreshold: score >= threshold };
}
