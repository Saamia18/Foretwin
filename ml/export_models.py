"""Export the trained models to JSON for browser inference (src/ml/anomaly.ts, src/ml/risk.ts),
copy metrics into public/models/ and write the parity fixture ml/out/parity.json."""
import json

import numpy as np

from common import MODELS, OUT, ROOT, SEED, load_features, load_pickle, write_json

anom = load_pickle("anomaly.pkl")
risk = load_pickle("risk.pkl")
features = anom["all_features"]
anom_features = anom["features"]
feature_index = [features.index(f) for f in anom_features]
n_features = len(anom_features)


def tree_arrays(t, feature_map=None) -> dict:
    feat = t.feature.astype(int)
    if feature_map is not None:
        feat = np.where(feat >= 0, np.asarray(feature_map)[np.clip(feat, 0, None)], feat)
    return {"feature": feat.tolist(), "threshold": t.threshold.tolist(),
            "left": t.children_left.astype(int).tolist(), "right": t.children_right.astype(int).tolist()}


def forest(regime: str) -> dict:
    iforest = anom[regime]["model"]
    trees = []
    for est, feats in zip(iforest.estimators_, iforest.estimators_features_):
        d = tree_arrays(est.tree_, None if len(feats) == n_features else feats)
        d["n_node_samples"] = est.tree_.n_node_samples.astype(int).tolist()
        trees.append(d)
    return {"max_samples": int(iforest.max_samples_), "default_threshold": anom[regime]["default"],
            "thresholds": anom[regime]["thresholds"], "trees": trees}


write_json(MODELS / "anomaly.json", {
    "kind": "isolation_forest_pair", "version": "v2", "features": features,
    "feature_index": feature_index, "model_features": anom_features, "sustain": anom["sustain"],
    "regimes": {"running": forest("running"), "idle": forest("idle")},
    "regime_rule": "running forest when the machine ran in every sample of the window, otherwise the idle forest",
    "normaliser": "c(max_samples) = 2 H(max_samples - 1) - 2 (max_samples - 1) / max_samples",
    "note": "Tree feature indices refer to model_features (x[feature_index[i]]). Inputs are cast to float32 before comparing with thresholds (x <= threshold goes left), as in scikit-learn. Alert after `sustain` consecutive windows at or above the machine type's threshold (default_threshold when the type is not listed).",
})

risk_trees = []
for est in risk["model"].estimators_:
    t = est.tree_
    v = t.value[:, 0, :]
    d = tree_arrays(t)
    d["prob"] = (v[:, 1] / v.sum(axis=1)).tolist()
    risk_trees.append(d)
write_json(MODELS / "risk.json", {
    "kind": "random_forest", "features": features, "classes": [0, 1], "horizon": 120,
    "note": "prob = P(failure within the horizon) at each node; average the leaf values across trees.",
    "trees": risk_trees,
})

# Healthy baseline per machine (healthy windows where the machine ran the whole window), for the
# plain-words explanations in the browser (src/ml/explain.ts): deviation = (x - mean) / std.
train_df, _ = load_features("train")
healthy = train_df[(train_df["state"] == "healthy") & (train_df["run_state"] == "running") & (train_df["running_frac"] >= 1) & (train_df["mode"] != "episodic")]
baseline = {}
for m, g in healthy.groupby("machine"):
    baseline[m] = {"mean": g[features].mean().round(6).tolist(), "std": g[features].std(ddof=0).clip(lower=1e-6).round(6).tolist(), "n": int(len(g))}

write_json(MODELS / "features.json", {
    "names": features, "window": 60, "stride": 5,
    "healthy_baseline": baseline,
    "healthy_baseline_rule": "training windows with state healthy, run_state running, running for the whole window, no episodic fault; per machine mean and population std of each feature",
    "normalisation": "Each channel is divided by the machine type's nominal value (CHANNEL_SPECS) before the statistics.",
    "slope_units": "per sim-hour of the normalised signal",
    "source": "src/ml/features.ts",
})

metrics = json.loads((OUT / "metrics.json").read_text(encoding="utf-8"))
metrics["anomaly_training"] = json.loads((OUT / "anomaly_train.json").read_text(encoding="utf-8"))
metrics["risk_training"] = json.loads((OUT / "risk_train.json").read_text(encoding="utf-8"))
v1 = ROOT / "ml" / "v1_metrics.json"
if v1.exists():
    metrics["v1"] = json.loads(v1.read_text(encoding="utf-8"))
rc = OUT / "rootcause.json"
if rc.exists():
    metrics["rootcause"] = json.loads(rc.read_text(encoding="utf-8"))
# External check (npm run ml:external, needs the MetroPT-3 CSV): keep it, from ml/out or the current file.
ext = OUT / "external.json"
if ext.exists():
    metrics["external"] = json.loads(ext.read_text(encoding="utf-8"))
elif (MODELS / "metrics.json").exists():
    old = json.loads((MODELS / "metrics.json").read_text(encoding="utf-8"))
    if "external" in old:
        metrics["external"] = old["external"]
ext2 = OUT / "external_v2.json"
if ext2.exists():
    metrics["external_v2"] = json.loads(ext2.read_text(encoding="utf-8"))
elif (MODELS / "metrics.json").exists():
    old = json.loads((MODELS / "metrics.json").read_text(encoding="utf-8"))
    if "external_v2" in old:
        metrics["external_v2"] = old["external_v2"]
ext3 = OUT / "external_skab.json"
if ext3.exists():
    metrics["external_skab"] = json.loads(ext3.read_text(encoding="utf-8"))
elif (MODELS / "metrics.json").exists():
    old = json.loads((MODELS / "metrics.json").read_text(encoding="utf-8"))
    if "external_skab" in old:
        metrics["external_skab"] = old["external_skab"]
ext4 = OUT / "external_skab_v2.json"
if ext4.exists():
    metrics["external_skab_v2"] = json.loads(ext4.read_text(encoding="utf-8"))
elif (MODELS / "metrics.json").exists():
    old = json.loads((MODELS / "metrics.json").read_text(encoding="utf-8"))
    if "external_skab_v2" in old:
        metrics["external_skab_v2"] = old["external_skab_v2"]
write_json(MODELS / "metrics.json", metrics)

df, _ = load_features("test")
rows = df.sample(n=200, random_state=SEED)[features].to_numpy()
write_json(OUT / "parity.json", {
    "features": features, "rows": rows.tolist(),
    "anomaly_running": (-anom["running"]["model"].score_samples(rows[:, feature_index])).tolist(),
    "anomaly_idle": (-anom["idle"]["model"].score_samples(rows[:, feature_index])).tolist(),
    "risk": risk["model"].predict_proba(rows)[:, 1].tolist(),
})
sizes = {f.name: f.stat().st_size // 1024 for f in MODELS.glob("*.json")}
print(f"exported public/models: {sizes} (KB), parity fixture 200 rows")
