"""SKAB check v2: per-file calibration. npm run ml:skab, step 3 of 3.

Exploratory: designed after seeing v1 (skab_check.py, the `external_skab` block, left unchanged).
Fixed before the test files were scored, and run on them once. Writes `external_skab_v2`.

- K = the largest round number (multiple of 100, or of 10 below 100) below the earliest labelled
  anomaly start, in rows, across the train and validation files only. Test files are not looked at.
- Per-file calibration (causal): each feature becomes (x - median) / (1.4826 * MAD) over the windows
  that lie wholly inside the first K rows of the same file. A feature with MAD 0 is scaled by its
  calibration standard deviation, or by 1 if that is 0 too.
- Only windows that start at or after row K are scored.
- Same features, labels, split, IsolationForest settings, 99th-percentile validation threshold,
  fixed-threshold channels and percentiles, and persistence as v1, on the normalised values.
"""
import json

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

from common import DATA, MODELS, OUT, SEED, prf, write_json

LABEL = "v2 designed after seeing v1 (exploratory); 8 test files; lab testbed; not an accuracy claim"
WINDOW = 60

main = json.loads((MODELS / "metrics.json").read_text(encoding="utf-8"))
v1 = main.get("external_skab")
if not v1:
    raise SystemExit("Missing the external_skab block in metrics.json. Run: npm run ml:skab")
info = json.loads((OUT / "skab_files.json").read_text(encoding="utf-8"))
N = int(v1["setup"]["persistence"])
features = v1["setup"]["features"]
v1_limits = v1["setup"]["baseline_limits"]
HI, LO = 99.5, 0.5

# K from train and validation files only.
starts = [f["anomaly_start_row"] for f in info["files"] if f["split"] in ("train", "validation") and f["anomaly_start_row"] is not None]
earliest = min(starts)
step = 100 if earliest > 100 else 10
K = ((earliest - 1) // step) * step
assert 0 < K < earliest and K >= WINDOW

df = pd.read_csv(DATA / "skab_features.csv").sort_values(["file", "end"]).reset_index(drop=True)
df["label"] = df["label"].astype(bool)
df["pre_anomaly"] = df["pre_anomaly"].astype(bool)
df["start_row"] = df["end"] - WINDOW + 1
zcols = [f"z_{c}" for c in features]
parts = []
for name, g in df.groupby("file", sort=False):
    cal = g[g["end"] < K][features].to_numpy(float)
    med = np.median(cal, axis=0)
    scale = 1.4826 * np.median(np.abs(cal - med), axis=0)
    sd = cal.std(axis=0)
    scale = np.where(scale > 0, scale, np.where(sd > 0, sd, 1.0))
    g = g[g["start_row"] >= K].copy()
    g[zcols] = (g[features].to_numpy(float) - med) / scale
    g["n_cal"] = len(cal)
    parts.append(g)
s = pd.concat(parts, ignore_index=True)
n_cal = int(s.groupby("file")["n_cal"].first().min())

fit = s[(s["split"] == "train") & s["pre_anomaly"]]
val = s[(s["split"] == "validation") & s["pre_anomaly"]]
test = s[s["split"] == "test"].copy()
assert len(fit) and len(val) and len(test)

model = IsolationForest(n_estimators=100, max_samples=256, random_state=SEED).fit(fit[zcols].to_numpy())
threshold = float(np.percentile(-model.score_samples(val[zcols].to_numpy()), 99))
limits = {}
for c, lim in v1_limits.items():
    z = fit[f"z_{c}"]
    limits[c] = {"high": float(np.percentile(z, HI))} if "low" not in lim else {"low": float(np.percentile(z, LO)), "high": float(np.percentile(z, HI))}

# ---- the single test run --------------------------------------------------------------------------
test["model_raw"] = -model.score_samples(test[zcols].to_numpy()) >= threshold
raw = np.zeros(len(test), dtype=bool)
for c, lim in limits.items():
    z = test[f"z_{c}"].to_numpy()
    raw |= z > lim["high"]
    if "low" in lim:
        raw |= z < lim["low"]
test["baseline_raw"] = raw
for col in ("model", "baseline"):
    test[col] = test.groupby("file")[f"{col}_raw"].transform(lambda x: x.astype(int).rolling(N, min_periods=N).sum() == N).astype(bool)

file_info = {f["file"]: f for f in info["files"]}
side = {}
for col in ("model", "baseline"):
    episodes, hours = 0, 0.0
    for name, g in test.groupby("file"):
        pre = g[g["pre_anomaly"]][col].astype(int)
        episodes += int(pre.iloc[0] + (pre.diff() == 1).sum()) if len(pre) else 0
        hours += max(0.0, file_info[name]["anomaly_start_s"] - g["t_end_s"].iloc[0]) / 3600
    side[col] = {**prf(test[col], test["label"]), "false_alarms_per_hour": episodes / hours if hours else None,
                 "false_alarm_episodes": episodes, "normal_hours": hours}
per_file = []
for name, g in test.groupby("file"):
    fi = file_info[name]
    start = fi["anomaly_start_s"]
    row = {"file": name, "description": fi["description"], "anomaly_start_s": start, "duration_s": fi["duration_s"],
           "windows": int(len(g)), "anomaly_windows": int(g["label"].sum())}
    for col in ("model", "baseline"):
        after = g[(g["t_end_s"] >= start) & g[col]]
        before = g[g["t_end_s"] < start]
        row[col] = None if after.empty else {"delay_s": float(after["t_end_s"].iloc[0] - start),
                                             "alerting_at_start": bool(len(before) and before[col].iloc[-1])}
        row[f"{col}_pre_alert_share"] = float(before[col].mean()) if len(before) else None
    per_file.append(row)

external_skab_v2 = {
    "name": "v2: per-file calibration",
    "label": LABEL,
    "limits": [
        "Designed after seeing v1's results, so this is exploratory. The design was fixed before the test files were scored, and they were scored once.",
        f"Each file's first {K} rows are used for calibration and not scored, so v2 scores fewer windows than v1.",
        "Calibration assumes the start of each experiment is normal running.",
    ],
    "setup": {
        "calibration_rows": K,
        "calibration_rule": f"K = {K}: the largest round number below the earliest labelled anomaly start in the train and validation files (row {earliest}); each feature as (x - median) / (1.4826 x MAD) over the windows wholly inside the first {K} rows of the same file (at least {n_cal} windows; causal); only windows starting at or after row {K} are scored",
        "fit": {"files": int(fit["file"].nunique()), "normal_windows": int(len(fit))},
        "validation": {"files": int(val["file"].nunique()), "normal_windows": int(len(val))},
        "test": {"files": int(test["file"].nunique()), "windows": int(len(test)), "anomaly_windows": int(test["label"].sum()),
                 "pre_anomaly_windows": int(test["pre_anomaly"].sum())},
        "model_rule": f"IsolationForest(n_estimators=100, max_samples=256, random_state=42) on calibrated normal train windows; alert when score >= {threshold:.4f} (99th percentile of calibrated normal validation windows)",
        "baseline_rule": "calibrated window mean " + "; ".join(
            f"{c} > {lim['high']:.3g}" if "low" not in lim else f"{c} outside [{lim['low']:.3g}, {lim['high']:.3g}]" for c, lim in limits.items()
        ) + f" (limits: {LO}th / {HI}th percentile of calibrated normal train windows)",
        "baseline_limits": limits,
        "persistence": N,
        "false_alarm_rule": "alert episodes starting in scored windows that end before the labelled anomaly, per hour from the first scored window end to the anomaly start",
    },
    "test": side,
    "files": per_file,
}
write_json(OUT / "external_skab_v2.json", external_skab_v2)
main["external_skab_v2"] = external_skab_v2
write_json(MODELS / "metrics.json", main)

print(f"K = {K} (earliest train/validation anomaly start row {earliest}); fit {len(fit)}, validation {len(val)}, test {len(test)} windows")
for col in ("model", "baseline"):
    a, b = side[col], v1["test"][col]
    print(f"{col:8s} v2 P {a['precision']:.3f} R {a['recall']:.3f} F1 {a['f1']:.3f} FA/h {a['false_alarms_per_hour']:.2f}"
          f"  | v1 P {b['precision']:.3f} R {b['recall']:.3f} F1 {b['f1']:.3f} FA/h {b['false_alarms_per_hour']:.2f}")
for r in per_file:
    fmt = lambda v: "not detected" if v is None else f"{v['delay_s']:.0f} s{' (already alerting)' if v['alerting_at_start'] else ''}"
    print(f"{r['file']:10s} model {fmt(r['model']):26s} baseline {fmt(r['baseline'])}")
