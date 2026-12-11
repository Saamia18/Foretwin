"""External check on real data: SKAB water-pump testbed. npm run ml:skab, step 2 of 2.

Reads ml/data/skab_features.csv (scripts/gen-skab.ts, features from src/ml/features.ts) and writes an
"external_skab" block into public/models/metrics.json. The MetroPT blocks are left untouched.

Design, fixed before the test files were scored, run on them once:
- Split by file (scripts/lib/skab.ts): experiment files sorted by folder and numeric name; index mod 4
  = 3 test, = 2 validation, else train. The anomaly-free file is train.
- Window label = the SKAB `anomaly` flag of the window's last row. Normal = whole window before the
  first labelled anomaly of its file. Label columns are never features.
- IsolationForest(n_estimators=100, max_samples=256, random_state=42) on normal windows of the train
  files (kurtosis features left out, as in the main model). Threshold = 99th percentile of scores on
  the normal windows of the validation files.
- Fixed-threshold baseline on window means, limits from the same normal train windows: either
  accelerometer mean or motor temperature mean above its 99.5th percentile, or current or pressure
  mean outside its 0.5th to 99.5th percentile.
- Both alert after 3 consecutive windows over the limit (within one file).
- Report on test files: window precision, recall, F1; false alarms per hour before each anomaly;
  detection delay after the labelled anomaly start. The anomalies are induced: delay, never lead time.
"""
import json

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

from common import DATA, MODELS, OUT, SEED, anomaly_features, prf, write_json

N = 3
HI, LO = 99.5, 0.5
BASE_HIGH = ["vib_acc1_mean", "vib_acc2_mean", "temp_motor_mean"]
BASE_BOTH = ["energy_current_mean", "pressure_mean"]

path = DATA / "skab_features.csv"
if not path.exists():
    raise SystemExit(f"Missing {path}. Run: npm run ml:skab")
if not (MODELS / "metrics.json").exists():
    raise SystemExit("Missing public/models/metrics.json. Run: npm run ml")
info = json.loads((OUT / "skab_files.json").read_text(encoding="utf-8"))
df = pd.read_csv(path).sort_values(["file", "end"]).reset_index(drop=True)
meta = ["file", "split", "end", "t_end_s", "anomaly_start_s", "label", "pre_anomaly"]
features = anomaly_features([c for c in df.columns if c not in meta])
assert not df[features].isna().any().any(), "NaN in SKAB features"
df["label"] = df["label"].astype(bool)
df["pre_anomaly"] = df["pre_anomaly"].astype(bool)

fit = df[(df["split"] == "train") & df["pre_anomaly"]]
val = df[(df["split"] == "validation") & df["pre_anomaly"]]
test = df[df["split"] == "test"].copy()
assert len(fit) and len(val) and len(test)

model = IsolationForest(n_estimators=100, max_samples=256, random_state=SEED).fit(fit[features].to_numpy())
threshold = float(np.percentile(-model.score_samples(val[features].to_numpy()), 99))
limits = {c: {"high": float(np.percentile(fit[c], HI))} for c in BASE_HIGH}
limits.update({c: {"low": float(np.percentile(fit[c], LO)), "high": float(np.percentile(fit[c], HI))} for c in BASE_BOTH})

# ---- the single test run --------------------------------------------------------------------------
test["score"] = -model.score_samples(test[features].to_numpy())
test["model_raw"] = test["score"] >= threshold
raw = np.zeros(len(test), dtype=bool)
for c, lim in limits.items():
    raw |= test[c].to_numpy() > lim["high"]
    if "low" in lim:
        raw |= test[c].to_numpy() < lim["low"]
test["baseline_raw"] = raw
for col in ("model", "baseline"):
    test[col] = test.groupby("file")[f"{col}_raw"].transform(lambda x: x.astype(int).rolling(N, min_periods=N).sum() == N).astype(bool)

file_info = {f["file"]: f for f in info["files"]}
side = {}
per_file = []
for col in ("model", "baseline"):
    episodes, hours = 0, 0.0
    for name, g in test.groupby("file"):
        pre = g[g["pre_anomaly"]][col].astype(int)
        episodes += int(pre.iloc[0] + (pre.diff() == 1).sum()) if len(pre) else 0
        fi = file_info[name]
        hours += max(0.0, fi["anomaly_start_s"] - fi["first_window_end_s"]) / 3600
    side[col] = {**prf(test[col], test["label"]), "false_alarms_per_hour": episodes / hours if hours else None,
                 "false_alarm_episodes": episodes, "normal_hours": hours}
for name, g in test.groupby("file"):
    fi = file_info[name]
    start = fi["anomaly_start_s"]
    row = {"file": name, "description": fi["description"], "anomaly_start_s": start, "duration_s": fi["duration_s"],
           "windows": int(len(g)), "anomaly_windows": int(g["label"].sum())}
    for col in ("model", "baseline"):
        after = g[(g["t_end_s"] >= start) & g[col]]
        before = g[(g["t_end_s"] < start)]
        row[col] = None if after.empty else {
            "delay_s": float(after["t_end_s"].iloc[0] - start),
            "alerting_at_start": bool(len(before) and before[col].iloc[-1]),
        }
        row[f"{col}_pre_alert_share"] = float(before[col].mean()) if len(before) else None
    per_file.append(row)

splits = {s: [f["file"] for f in info["files"] if f["split"] == s] for s in ("train", "validation", "test")}
gaps = [f["max_gap_s"] for f in info["files"] if f["max_gap_s"] is not None]
external_skab = {
    "name": "SKAB pump testbed",
    "label": "on a few real laboratory test files; not an accuracy claim",
    "dataset": "Skoltech Anomaly Benchmark (SKAB) v0.9: a laboratory water-pump testbed with real sensors",
    "licence": "GPL v3.0",
    "attribution": ["Katser, I. D. and Kozitsin, V. O. (2020). Skoltech Anomaly Benchmark (SKAB). Kaggle. doi:10.34740/KAGGLE/DSV/1693952."],
    "facts": [
        "A real laboratory water-pump testbed, not a factory.",
        "Real sensors: two accelerometers, motor current and voltage, loop pressure, motor body and fluid temperature, flow rate.",
        "Each CSV is one experiment with one induced anomaly; one machine; about one sample per second.",
    ],
    "limits": [
        "A laboratory testbed, not a production line or a connected plant.",
        "The anomalies were induced on purpose (valve closures, leaks, rotor imbalance, cavitation and others), so this measures detection delay, not early warning or lead time.",
        f"Only {len(splits['test'])} test files, one anomaly each: a small-sample check, not an accuracy claim.",
        "The design was written down before the test files were scored, and they were scored once.",
    ],
    "setup": {
        "channels": [{"column": c["column"], "name": c["name"], "role": c["role"]} for c in info["channels"]],
        "features": features,
        "feature_rule": f"per channel mean, std, rms, peak and slope over {info['window']} rows, stride {info['stride']} (kurtosis left out), plus motor temperature vs accelerometer 1 correlation; computed by src/ml/features.ts",
        "sampling": f"recorded rows kept as they are (no resampling); median spacing 1 s, largest gap {max(gaps):.0f} s",
        "split_rule": "experiment files sorted by folder and numeric name; index mod 4 = 3 test, = 2 validation, else train; anomaly-free file in train",
        "files": splits,
        "label_rule": "window label = SKAB anomaly flag of the window's last row; normal = whole window before the file's first labelled anomaly",
        "fit": {"files": len(splits["train"]), "normal_windows": int(len(fit))},
        "validation": {"files": len(splits["validation"]), "normal_windows": int(len(val))},
        "test": {"files": len(splits["test"]), "windows": int(len(test)), "anomaly_windows": int(test["label"].sum()),
                 "pre_anomaly_windows": int(test["pre_anomaly"].sum())},
        "model_rule": f"IsolationForest(n_estimators=100, max_samples=256, random_state=42) on normal train windows; alert when score >= {threshold:.4f} (99th percentile of normal validation windows)",
        "baseline_rule": "window mean " + "; ".join(
            f"{c} > {lim['high']:.4g}" if "low" not in lim else f"{c} outside [{lim['low']:.4g}, {lim['high']:.4g}]" for c, lim in limits.items()
        ) + f" (limits: {LO}th / {HI}th percentile of normal train windows)",
        "baseline_limits": limits,
        "persistence": N,
        "persistence_rule": f"alert after {N} consecutive windows over the limit, for both",
        "false_alarm_rule": "alert episodes starting in windows that end before the labelled anomaly, per hour from the first window end to the anomaly start",
        "delay_rule": "seconds from the labelled anomaly start to the end of the first alerted window at or after it",
    },
    "test": side,
    "files": per_file,
}
write_json(OUT / "external_skab.json", external_skab)
main = json.loads((MODELS / "metrics.json").read_text(encoding="utf-8"))
main["external_skab"] = external_skab
write_json(MODELS / "metrics.json", main)

print(f"fit {len(fit)} normal windows ({len(splits['train'])} files), validation {len(val)} ({len(splits['validation'])} files), test {len(test)} windows ({len(splits['test'])} files)")
for col in ("model", "baseline"):
    s = side[col]
    print(f"{col:8s} P {s['precision']:.3f} R {s['recall']:.3f} F1 {s['f1']:.3f} FA/h {s['false_alarms_per_hour']:.2f} ({s['false_alarm_episodes']} in {s['normal_hours']:.2f} h)")
for r in per_file:
    fmt = lambda v: "not detected" if v is None else f"{v['delay_s']:.0f} s{' (already alerting)' if v['alerting_at_start'] else ''}"
    print(f"{r['file']:10s} model {fmt(r['model']):26s} baseline {fmt(r['baseline'])}")
