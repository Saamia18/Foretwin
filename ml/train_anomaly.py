"""Anomaly model v2. Everything here uses training seeds only; thresholds and the persistence are
chosen on the validation seeds (every fifth training seed), never on the test seeds.

- Two IsolationForests (n_estimators=100, max_samples=256, random_state=42) on healthy windows:
  "running" for windows where the machine ran in every sample, "idle" (the idle check) for the rest
  (starved or blocked; a machine that is merely starved or blocked is behaving normally).
- Kurtosis features are left out of the anomaly model.
- Alert threshold per machine type and regime = 99th percentile of healthy validation scores
  (a regime-wide 99th percentile when a type has fewer than MIN_PER_TYPE validation windows).
- Persistence N (alert after N consecutive windows over threshold) = the N in N_CHOICES with the best
  window-level F1 on the validation seeds. The same N is applied to the baseline at evaluation.
Score s = 2^(-E[h]/c(max_samples)) (Liu, Ting and Zhou 2008) = -score_samples() in scikit-learn."""
import numpy as np
from sklearn.ensemble import IsolationForest

from common import (OUT, SEED, anomaly_features, healthy_windows, is_running, is_validation_seed, load_features,
                    prf, save_pickle, score_anomaly, sustained, window_eval_mask, write_json)

MIN_PER_TYPE = 200
N_CHOICES = [1, 2, 3, 4, 6]

df, all_features = load_features("train")
features = anomaly_features(all_features)
val_seed = df["seed"].map(is_validation_seed)
healthy = healthy_windows(df)
running = is_running(df)

anom = {"features": features, "all_features": all_features}
info = {"features": features, "regimes": {}}
for regime, mask in (("running", running), ("idle", ~running)):
    fit = df[healthy & mask & ~val_seed]
    val = df[healthy & mask & val_seed]
    model = IsolationForest(n_estimators=100, max_samples=256, random_state=SEED).fit(fit[features].to_numpy())
    scores = -model.score_samples(val[features].to_numpy())
    default = float(np.percentile(scores, 99))
    thresholds = {}
    for t, s in val.assign(score=scores).groupby("machine_type")["score"]:
        if len(s) >= MIN_PER_TYPE:
            thresholds[t] = float(np.percentile(s, 99))
    anom[regime] = {"model": model, "thresholds": thresholds, "default": default}
    info["regimes"][regime] = {"fit_windows": int(len(fit)), "validation_windows": int(len(val)),
                               "default_threshold": default, "thresholds": thresholds}
    print(f"{regime}: fit {len(fit)}, validation {len(val)}, default threshold {default:.4f}, "
          f"per-type {', '.join(f'{k} {v:.3f}' for k, v in sorted(thresholds.items()))}")

# Persistence on the validation seeds (window-level F1, degrading = positive).
val = df[val_seed].sort_values(["run_id", "machine", "t_end"]).reset_index(drop=True)
score, thr = score_anomaly(anom, val)
val["alert_raw"] = score >= thr
ev = window_eval_mask(val)
f1 = {}
for n in N_CHOICES:
    f1[n] = prf(sustained(val, "alert_raw", n)[ev], (val["state"] == "degrading")[ev])["f1"]
best = max(N_CHOICES, key=lambda n: (f1[n], -n))
anom["sustain"] = best
info.update({"sustain": best, "validation_f1_by_sustain": {str(k): v for k, v in f1.items()},
             "validation_runs": int(df.loc[val_seed, "run_id"].nunique()),
             "threshold_rule": "99th percentile of healthy validation scores, per machine type and regime",
             "fit_windows": sum(r["fit_windows"] for r in info["regimes"].values()),
             "validation_windows": sum(r["validation_windows"] for r in info["regimes"].values())})
print(f"persistence: validation F1 by N {', '.join(f'{k}: {v:.3f}' for k, v in f1.items())} -> N = {best}")

save_pickle(anom, "anomaly.pkl")
write_json(OUT / "anomaly_train.json", info)
