"""RandomForestClassifier for P(failure within the next 120 samples), trained on healthy and
gradual-fault training runs."""
from sklearn.ensemble import RandomForestClassifier

from common import SEED, load_features, load_runs, risk_windows, save_pickle, write_json, OUT

df, features = load_features("train")
runs = load_runs("train")
data = df[risk_windows(df, runs)]
X, y = data[features].to_numpy(), data["fail_120"].to_numpy()

model = RandomForestClassifier(
    n_estimators=60, max_depth=8, class_weight="balanced", random_state=SEED, n_jobs=-1,
)
model.fit(X, y)
save_pickle({"model": model, "features": features}, "risk.pkl")
write_json(OUT / "risk_train.json", {"windows": int(len(data)), "positives": int(y.sum())})
print(f"risk: fit on {len(data)} windows ({int(y.sum())} positive)")
