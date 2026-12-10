"""External check on real data: MetroPT-3 air compressor (UCI dataset 791). npm run ml:external, step 2 of 2.

Reads ml/data/external_features.csv (scripts/gen-external.ts, features from src/ml/features.ts) and
writes an "external" block into public/models/metrics.json, kept apart from the simulated results.

- Labels come only from the four failure reports in ml/external/Data Description_Metro.pdf.
  Failure window: its last minute falls inside a reported interval. Healthy window: no minute of it
  within LOOKBACK before a reported start or AFTER after a reported end. Everything else is left
  unlabelled; nothing is called "degrading", because the reports do not say when degradation starts.
- Time split, no shuffling: February 2020 trains (fit on 1 to 22 Feb, validation 23 to 29 Feb, no
  window straddles the boundary), March onwards is the test period, scored once.
- IsolationForest(n_estimators=100, max_samples=256, random_state=42) on healthy fit windows,
  kurtosis features left out as in the main model. Threshold = 99th percentile of healthy validation scores.
- Baseline: oil temperature window mean above, or TP3 window mean below, fixed limits set at the
  99th / 1st percentile of the validation windows.
- Same persistence for both: alert after N consecutive scored windows over the limit. The validation
  week has no failure windows, so N cannot be tuned there for F1; N is taken from the main model
  (anomaly_training.sustain), fixed before the test period was scored.
"""
import json
from datetime import timedelta

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

from common import DATA, MODELS, OUT, SEED, anomaly_features, prf, write_json

STRIDE_MIN = 5
MIN_COVERAGE = 54  # of 60 minutes with data; sparser windows are skipped and break persistence chains
LOOKBACK = timedelta(days=7)
AFTER = timedelta(days=3)
FIT_END = pd.Timestamp("2020-02-23 00:00")
TEST_START = pd.Timestamp("2020-03-01 00:00")
# Failure reports, as listed in Data Description_Metro.pdf (the PDF numbers the second one "#1" too).
FAILURES = [
    {"id": "#1", "start": "2020-04-18 00:00", "end": "2020-04-18 23:59", "type": "Air leak", "report": ""},
    {"id": "#2 (listed as #1)", "start": "2020-05-29 23:30", "end": "2020-05-30 06:00", "type": "Air leak", "report": "Maintenance on 30Apr at 12:00"},
    {"id": "#3", "start": "2020-06-05 10:00", "end": "2020-06-07 14:30", "type": "Air leak", "report": "Maintenance on 8Jun at 16:00"},
    {"id": "#4", "start": "2020-07-15 14:30", "end": "2020-07-15 19:00", "type": "Air leak", "report": "Maintenance on 16Jul at 00:00"},
]

path = DATA / "external_features.csv"
if not path.exists():
    raise SystemExit(f"Missing {path}. Run: npm run ml:external")
sampling = json.loads((OUT / "external_sampling.json").read_text(encoding="utf-8"))
main = json.loads((MODELS / "metrics.json").read_text(encoding="utf-8"))
N = int(main["anomaly_training"]["sustain"])

df = pd.read_csv(path, parse_dates=["t_end"])
df = df[df["coverage"] >= MIN_COVERAGE].sort_values("t_end").reset_index(drop=True)
features = anomaly_features([c for c in df.columns if c not in ("t_end", "coverage")])
df["t_start"] = df["t_end"] - pd.Timedelta(minutes=59)

fails = [{**f, "s": pd.Timestamp(f["start"]), "e": pd.Timestamp(f["end"])} for f in FAILURES]
df["failure"] = False
df["near"] = False
for f in fails:
    df["failure"] |= (df["t_end"] >= f["s"]) & (df["t_end"] <= f["e"])
    df["near"] |= (df["t_end"] >= f["s"] - LOOKBACK) & (df["t_start"] <= f["e"] + AFTER)
df["healthy"] = ~df["near"]

fit = df[(df["t_end"] < FIT_END) & df["healthy"]]
val = df[(df["t_start"] >= FIT_END) & (df["t_end"] < TEST_START) & df["healthy"]]
test = df[df["t_start"] >= TEST_START].copy()
assert not test["t_end"].lt(TEST_START).any() and len(fit) and len(val)

model = IsolationForest(n_estimators=100, max_samples=256, random_state=SEED).fit(fit[features].to_numpy())
val_scores = -model.score_samples(val[features].to_numpy())
threshold = float(np.percentile(val_scores, 99))
temp_hi = float(np.percentile(val["temp_oil_mean"], 99))
tp3_lo = float(np.percentile(val["pressure_tp3_mean"], 1))

test["score"] = -model.score_samples(test[features].to_numpy())
test["model_raw"] = test["score"] >= threshold
test["baseline_raw"] = (test["temp_oil_mean"] > temp_hi) | (test["pressure_tp3_mean"] < tp3_lo)
# Consecutive windows are 5 minutes apart; a skipped (sparse) window starts a new chain.
test["chain"] = (test["t_end"].diff() != pd.Timedelta(minutes=STRIDE_MIN)).cumsum()
for col in ("model", "baseline"):
    test[col] = test.groupby("chain")[f"{col}_raw"].transform(lambda s: s.astype(int).rolling(N, min_periods=N).sum() == N).astype(bool)


def episodes(frame: pd.DataFrame, col: str) -> int:
    seg = (frame["t_end"].diff() != pd.Timedelta(minutes=STRIDE_MIN)).cumsum()
    return int(sum(s.astype(int).iloc[0] + (s.astype(int).diff() == 1).sum() for _, s in frame.groupby(seg)[col]))


lab = test[test["failure"] | test["healthy"]]
hw = test[test["healthy"]]
healthy_days = len(hw) * STRIDE_MIN / 1440
side = {}
for col in ("model", "baseline"):
    r = prf(lab[col], lab["failure"])
    side[col] = {**r, "false_alarms_per_day": episodes(hw, col) / healthy_days,
                 "alert_share_healthy": float(hw[col].mean())}

events = []
for f in fails:
    w = test[(test["t_end"] >= f["s"] - LOOKBACK) & (test["t_end"] <= f["e"])]
    inside = test[test["failure"] & (test["t_end"] >= f["s"]) & (test["t_end"] <= f["e"])]
    row = {"id": f["id"], "start": f["start"], "end": f["end"], "type": f["type"], "report": f["report"],
           "windows_in_interval": int(len(inside)),
           "expected_windows_in_interval": int((f["e"] - f["s"]).total_seconds() // 60 // STRIDE_MIN) + 1}
    for col in ("model", "baseline"):
        hit = w[w[col]]
        if len(hit):
            t = hit["t_end"].iloc[0]
            row[col] = {"first_alert": t.strftime("%Y-%m-%d %H:%M"), "lead_hours": (f["s"] - t).total_seconds() / 3600,
                        "at_lookback_limit": bool(t <= f["s"] - LOOKBACK + pd.Timedelta(minutes=STRIDE_MIN * N))}
        else:
            row[col] = None
        row[f"{col}_interval_recall"] = float(inside[col].mean()) if len(inside) else None
        before = w[w["t_end"] < f["s"]]
        row[f"{col}_lookback_alert_share"] = float(before[col].mean()) if len(before) else None
    events.append(row)

# Drift: monthly medians of the window means, to explain alerts that fire through the whole test period.
monthly = df.groupby(df["t_end"].dt.strftime("%Y-%m"))[["temp_oil_mean", "energy_current_mean"]].median()
drift = [{"month": k, "oil_temp_median": float(v["temp_oil_mean"]), "motor_current_median": float(v["energy_current_mean"])}
         for k, v in monthly.iterrows()]
hot = max(drift, key=lambda d: d["oil_temp_median"])

external = {
    "dataset": "MetroPT-3 (air compressor of a metro train APU), UCI Machine Learning Repository, dataset 791",
    "licence": "CC BY 4.0",
    "attribution": [
        "Davari, Veloso, Ribeiro, Pereira, Gama (2021). Predictive maintenance based on anomaly detection using deep learning for air production unit in the railway industry. IEEE DSAA 2021. doi:10.1109/DSAA53316.2021.9564181",
        "Veloso, Ribeiro, Pereira, Gama (2022). The MetroPT dataset for predictive maintenance. Scientific Data 9, 764. doi:10.1038/s41597-022-01877-3",
    ],
    "label": "small-sample check on real data, not an accuracy claim",
    "limits": [
        "Real data from one compressor on one metro train, not a connected plant: no starvation, blocking or cascades.",
        "No vibration channel, so vibration features and the temperature-vibration correlation are not computed.",
        "No labels, only four failure reports (all air leaks); healthy and failure windows are inferred from those reports.",
        "The time before a reported failure is left unlabelled, because the reports do not say when degradation starts.",
        f"Seasonal drift: the median oil temperature is {drift[0]['oil_temp_median']:.1f} C in the training month and up to {hot['oil_temp_median']:.1f} C ({hot['month']}). One month of training data does not cover this, so both detectors alert through much of the test period and the lead times mostly reflect the {LOOKBACK.days}-day look-back limit, not early warning.",
        f"With only {len(fails)} failures, these figures are a small-sample check, not an accuracy claim.",
    ],
    "sampling": sampling,
    "channels": {"temperature": ["Oil_temperature"], "pressure": ["TP2", "TP3", "Reservoirs"], "energy": ["Motor_current"], "vibration": []},
    "setup": {
        "features": features, "feature_rule": "channelStats from src/ml/features.ts on raw units, kurtosis left out as in the main model (Isolation Forest splits are unaffected by per-feature scaling)",
        "min_coverage_minutes": MIN_COVERAGE,
        "label_rule": f"failure: window ends inside a reported interval; healthy: no minute within {LOOKBACK.days} days before a reported start or {AFTER.days} days after a reported end; the rest unlabelled",
        "fit": {"from": str(df["t_end"].min()), "to": str(FIT_END), "healthy_windows": int(len(fit))},
        "validation": {"from": str(FIT_END), "to": str(TEST_START), "healthy_windows": int(len(val))},
        "test": {"from": str(TEST_START), "to": str(test["t_end"].max()), "windows": int(len(test)),
                 "failure_windows": int(test["failure"].sum()), "healthy_windows": int(len(hw)), "healthy_days": healthy_days},
        "model_rule": f"IsolationForest(n_estimators=100, max_samples=256, random_state=42) on healthy fit windows; alert when score >= {threshold:.4f} (99th percentile of healthy validation scores)",
        "baseline_rule": f"oil temperature window mean > {temp_hi:.2f} C or TP3 window mean < {tp3_lo:.3f} bar (99th / 1st percentile of validation windows)",
        "persistence": N,
        "persistence_rule": f"alert after {N} consecutive scored windows over the limit, for both; N is the main model's value because the validation week has no failure windows to tune it on",
        "lookback_days": LOOKBACK.days,
    },
    "test": side,
    "drift": drift,
    "events": events,
}
write_json(OUT / "external.json", external)
main["external"] = external
write_json(MODELS / "metrics.json", main)

print(f"fit {len(fit)}, validation {len(val)}, test {len(test)} windows ({int(test['failure'].sum())} failure, {len(hw)} healthy); N = {N}")
for col in ("model", "baseline"):
    s = side[col]
    print(f"{col:8s} precision {s['precision']:.3f} recall {s['recall']:.3f} false alarms/day {s['false_alarms_per_day']:.2f} healthy alert share {s['alert_share_healthy']:.2f}")
for e in events:
    fmt = lambda v: "no alert" if v is None else f"{v['lead_hours']:+.1f} h ({v['first_alert']})"
    print(f"{e['id']:18s} windows {e['windows_in_interval']}/{e['expected_windows_in_interval']}  model {fmt(e['model'])} [{e['model_lookback_alert_share']:.2f}]  baseline {fmt(e['baseline'])} [{e['baseline_lookback_alert_share']:.2f}]")
