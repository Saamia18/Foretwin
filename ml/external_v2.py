"""External check v2 on MetroPT-3: adaptive baseline. npm run ml:external, step 3 of 3.

Designed after seeing v1 (exploratory), fixed before the test period was scored, and run on it once.
v1 (external_check.py, the `external` block) is left as it is; this writes `external_v2`.

- Features per 60-minute window (stride 5) on the 1-minute resample: v1's channel features (oil
  temperature, TP2, TP3, Reservoirs, Motor_current; kurtosis left out) plus compressor duty from COMP
  (fraction of time loaded and unloaded, load/unload cycles), from scripts/gen-external.ts.
- Adaptive baseline: each feature becomes (x - median) / (1.4826 * MAD) over reference windows that end
  in the 14 days ending 7 days before the window (causal). The reference is recomputed every hour: for
  windows ending in hour H it is the windows ending in [H - 21 d, H - 7 d). Reference windows within
  3 days of a reported failure are left out. Windows with under 7 days of reference are skipped (not
  scored); a skipped window breaks persistence chains. A feature with MAD 0 is scaled by its reference
  standard deviation, or by 1 if that is 0 too.
- IsolationForest(n_estimators=100, max_samples=256, random_state=42) on healthy normalised windows of
  February before the validation week; threshold = 99th percentile of healthy validation scores
  (23 to 29 Feb). Same labels, persistence N and per-failure 7-day look-back as v1.
- Fixed-threshold alarm with the same adaptive baseline: normalised oil temperature mean above its
  99th percentile, or normalised TP3 mean below its 1st percentile, on the validation windows.
"""
import json
from datetime import timedelta

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

from common import DATA, MODELS, OUT, SEED, anomaly_features, prf, write_json

STRIDE_MIN = 5
REF_SPAN = timedelta(days=14)
REF_GAP = timedelta(days=7)
REF_MIN_DAYS = 7
REF_EXCLUDE = timedelta(days=3)
AFTER = timedelta(days=3)  # label rule, as in v1
FIT_END = pd.Timestamp("2020-02-23 00:00")
TEST_START = pd.Timestamp("2020-03-01 00:00")
DESIGN_NOTE = "designed after seeing v1 (exploratory); four failures only; not an accuracy claim"

for p in (DATA / "external_features.csv", DATA / "external_duty.csv"):
    if not p.exists():
        raise SystemExit(f"Missing {p}. Run: npm run ml:external")
main = json.loads((MODELS / "metrics.json").read_text(encoding="utf-8"))
v1 = main.get("external")
if not v1:
    raise SystemExit("Missing the v1 external block in metrics.json. Run: npm run ml:external")
N = int(v1["setup"]["persistence"])
MIN_COVERAGE = int(v1["setup"]["min_coverage_minutes"])
LOOKBACK = timedelta(days=int(v1["setup"]["lookback_days"]))
fails = [{**{k: e[k] for k in ("id", "start", "end", "type", "report")}, "s": pd.Timestamp(e["start"]), "e": pd.Timestamp(e["end"])}
         for e in v1["events"]]

df = pd.read_csv(DATA / "external_features.csv", parse_dates=["t_end"]).merge(
    pd.read_csv(DATA / "external_duty.csv", parse_dates=["t_end"]), on="t_end", how="inner", validate="one_to_one")
df = df[df["coverage"] >= MIN_COVERAGE].sort_values("t_end").reset_index(drop=True)
duty = ["comp_loaded_frac", "comp_unloaded_frac", "comp_cycles"]
features = anomaly_features([c for c in df.columns if c not in ("t_end", "coverage", *duty)]) + duty
df["t_start"] = df["t_end"] - pd.Timedelta(minutes=59)

df["failure"] = False
df["near"] = False
ref_ok = np.ones(len(df), dtype=bool)
for f in fails:
    df["failure"] |= (df["t_end"] >= f["s"]) & (df["t_end"] <= f["e"])
    df["near"] |= (df["t_end"] >= f["s"] - LOOKBACK) & (df["t_start"] <= f["e"] + AFTER)
    ref_ok &= ~((df["t_end"] >= f["s"] - REF_EXCLUDE) & (df["t_start"] <= f["e"] + REF_EXCLUDE)).to_numpy()
df["healthy"] = ~df["near"]

# Adaptive normalisation, hour by hour, from reference windows only.
X = df[features].to_numpy(float)
Z = np.full_like(X, np.nan)
t = df["t_end"].to_numpy()
hour = df["t_end"].dt.floor("h")
need = REF_MIN_DAYS * 1440 // STRIDE_MIN
for h, rows in df.groupby(hour).indices.items():
    i0, i1 = np.searchsorted(t, np.datetime64(h - REF_GAP - REF_SPAN)), np.searchsorted(t, np.datetime64(h - REF_GAP))
    R = X[i0:i1][ref_ok[i0:i1]]
    if len(R) < need:
        continue
    med = np.nanmedian(R, axis=0)
    scale = 1.4826 * np.nanmedian(np.abs(R - med), axis=0)
    sd = np.nanstd(R, axis=0)
    scale = np.where(scale > 0, scale, np.where(sd > 0, sd, 1.0))
    Z[rows] = (X[rows] - med) / scale
zcols = [f"z_{c}" for c in features]
df[zcols] = Z
df["scored"] = ~np.isnan(Z).any(axis=1)

s = df[df["scored"]]
fit = s[(s["t_end"] < FIT_END) & s["healthy"]]
val = s[(s["t_start"] >= FIT_END) & (s["t_end"] < TEST_START) & s["healthy"]]
test_all = df[df["t_start"] >= TEST_START]
test = s[s["t_start"] >= TEST_START].copy()
assert len(fit) and len(val) and not test["t_end"].lt(TEST_START).any()

model = IsolationForest(n_estimators=100, max_samples=256, random_state=SEED).fit(fit[zcols].to_numpy())
val_scores = -model.score_samples(val[zcols].to_numpy())
threshold = float(np.percentile(val_scores, 99))
temp_hi = float(np.percentile(val["z_temp_oil_mean"], 99))
tp3_lo = float(np.percentile(val["z_pressure_tp3_mean"], 1))

test["score"] = -model.score_samples(test[zcols].to_numpy())
test["model_raw"] = test["score"] >= threshold
test["baseline_raw"] = (test["z_temp_oil_mean"] > temp_hi) | (test["z_pressure_tp3_mean"] < tp3_lo)
test["chain"] = (test["t_end"].diff() != pd.Timedelta(minutes=STRIDE_MIN)).cumsum()
for col in ("model", "baseline"):
    test[col] = test.groupby("chain")[f"{col}_raw"].transform(lambda x: x.astype(int).rolling(N, min_periods=N).sum() == N).astype(bool)


def episodes(frame: pd.DataFrame, col: str) -> int:
    seg = (frame["t_end"].diff() != pd.Timedelta(minutes=STRIDE_MIN)).cumsum()
    return int(sum(x.astype(int).iloc[0] + (x.astype(int).diff() == 1).sum() for _, x in frame.groupby(seg)[col]))


lab = test[test["failure"] | test["healthy"]]
hw = test[test["healthy"]]
healthy_days = len(hw) * STRIDE_MIN / 1440
side = {}
for col in ("model", "baseline"):
    side[col] = {**prf(lab[col], lab["failure"]), "false_alarms_per_day": episodes(hw, col) / healthy_days,
                 "alert_share_healthy": float(hw[col].mean())}

events = []
for f in fails:
    w = test[(test["t_end"] >= f["s"] - LOOKBACK) & (test["t_end"] <= f["e"])]
    w_all = test_all[(test_all["t_end"] >= f["s"] - LOOKBACK) & (test_all["t_end"] <= f["e"])]
    inside = w[w["failure"]]
    row = {"id": f["id"], "start": f["start"], "end": f["end"], "type": f["type"], "report": f["report"],
           "windows_in_interval": int(len(inside)),
           "expected_windows_in_interval": int((f["e"] - f["s"]).total_seconds() // 60 // STRIDE_MIN) + 1,
           "lookback_windows_scored": int(len(w)), "lookback_windows_with_data": int(len(w_all))}
    for col in ("model", "baseline"):
        hit = w[w[col]]
        if len(hit):
            ts = hit["t_end"].iloc[0]
            row[col] = {"first_alert": ts.strftime("%Y-%m-%d %H:%M"), "lead_hours": (f["s"] - ts).total_seconds() / 3600,
                        "at_lookback_limit": bool(ts <= f["s"] - LOOKBACK + pd.Timedelta(minutes=STRIDE_MIN * N))}
        else:
            row[col] = None
        row[f"{col}_interval_recall"] = float(inside[col].mean()) if len(inside) else None
        before = w[w["t_end"] < f["s"]]
        row[f"{col}_lookback_alert_share"] = float(before[col].mean()) if len(before) else None
    events.append(row)

external_v2 = {
    "name": "v2: adaptive baseline",
    "label": DESIGN_NOTE,
    "limits": [
        "Designed after seeing v1's results, so this is exploratory. The design was fixed before the test period was scored and nothing was tuned on it.",
        "Four failure reports only (all air leaks): a small-sample check, not an accuracy claim.",
        "One machine (a single compressor), no vibration channel.",
        f"Windows with under {REF_MIN_DAYS} days of reference are not scored, so v2 scores fewer test windows than v1.",
    ],
    "setup": {
        "features": features,
        "feature_rule": "v1's channel features (kurtosis left out) plus compressor duty from COMP: fraction of time loaded and unloaded, and load/unload cycles per window",
        "baseline_rule_adaptive": f"each feature as (x - median) / (1.4826 x MAD) over reference windows ending in the {REF_SPAN.days} days that end {REF_GAP.days} days before the window (recomputed hourly; causal); reference windows within {REF_EXCLUDE.days} days of a reported failure left out; windows with under {REF_MIN_DAYS} days of reference skipped",
        "fit": {"from": str(fit["t_end"].min()), "to": str(FIT_END), "healthy_windows": int(len(fit))},
        "validation": {"from": str(FIT_END), "to": str(TEST_START), "healthy_windows": int(len(val))},
        "test": {"from": str(TEST_START), "to": str(test["t_end"].max()), "windows": int(len(test)),
                 "windows_with_data": int(len(test_all)), "failure_windows": int(test["failure"].sum()),
                 "healthy_windows": int(len(hw)), "healthy_days": healthy_days},
        "model_rule": f"IsolationForest(n_estimators=100, max_samples=256, random_state=42) on healthy normalised fit windows; alert when score >= {threshold:.4f} (99th percentile of healthy validation scores)",
        "baseline_rule": f"normalised oil temperature mean > {temp_hi:.2f} or normalised TP3 mean < {tp3_lo:.2f} (99th / 1st percentile of validation windows)",
        "persistence": N,
        "persistence_rule": f"alert after {N} consecutive scored windows over the limit, for both, as in v1",
        "lookback_days": LOOKBACK.days,
    },
    "test": side,
    "events": events,
}
write_json(OUT / "external_v2.json", external_v2)
main["external_v2"] = external_v2
write_json(MODELS / "metrics.json", main)

print(f"fit {len(fit)}, validation {len(val)}, test {len(test)} of {len(test_all)} windows scored ({int(test['failure'].sum())} failure, {len(hw)} healthy); N = {N}")
for col in ("model", "baseline"):
    a, b = side[col], v1["test"][col]
    print(f"{col:8s} v2 P {a['precision']:.3f} R {a['recall']:.3f} FA/d {a['false_alarms_per_day']:.2f} share {a['alert_share_healthy']:.2f}"
          f"  | v1 P {b['precision']:.3f} R {b['recall']:.3f} FA/d {b['false_alarms_per_day']:.2f} share {b['alert_share_healthy']:.2f}")
for e in events:
    fmt = lambda v: "no alert" if v is None else f"{v['lead_hours']:+.1f} h{' (limit)' if v['at_lookback_limit'] else ''}"
    print(f"{e['id']:18s} scored {e['lookback_windows_scored']}/{e['lookback_windows_with_data']} interval {e['windows_in_interval']}/{e['expected_windows_in_interval']}  model {fmt(e['model'])}  baseline {fmt(e['baseline'])}")
