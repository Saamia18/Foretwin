"""IsolationForest on healthy training windows; alert threshold = 99th percentile of healthy
validation scores. Score s = 2^(-E[h]/c(max_samples)) (Liu, Ting and Zhou 2008), which is
-score_samples() in scikit-learn: 0 to 1, higher = more anomalous."""
import numpy as np
from sklearn.ensemble import IsolationForest

from common import SEED, healthy_windows, is_validation_seed, load_features, save_pickle, write_json, OUT

df, features = load_features("train")
healthy = df[healthy_windows(df)]
val_mask = healthy["seed"].map(is_validation_seed)
fit, val = healthy[~val_mask], healthy[val_mask]

model = IsolationForest(n_estimators=100, max_samples=256, random_state=SEED)
model.fit(fit[features].to_numpy())
val_scores = -model.score_samples(val[features].to_numpy())
threshold = float(np.percentile(val_scores, 99))

save_pickle({"model": model, "features": features, "threshold": threshold}, "anomaly.pkl")
info = {
    "fit_windows": int(len(fit)),
    "validation_windows": int(len(val)),
    "validation_runs": int(val["run_id"].nunique()),
    "threshold": threshold,
    "threshold_rule": "99th percentile of anomaly scores on healthy validation windows",
}
write_json(OUT / "anomaly_train.json", info)
print(f"anomaly: fit on {len(fit)} healthy windows, threshold {threshold:.4f} from {len(val)} validation windows")
