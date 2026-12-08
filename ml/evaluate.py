"""Evaluate both models and the fixed-threshold baseline on the held-out test seeds.
Writes ml/out/metrics.json and figures in ml/out/figures/. Times are in sim-minutes (1 sample = 1)."""
from __future__ import annotations

import datetime as dt

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, roc_auc_score

from common import DATA, HORIZON, OUT, load_features, load_pickle, load_runs, risk_windows, write_json
from figures import save_figures

SUSTAIN = 2  # windows in a row above threshold = a sustained alert (10 sim-minutes at stride 5)
CASCADE_STATES = {"starved", "blocked", "tripped"}

df, features = load_features("test")
runs = load_runs("test")
anom = load_pickle("anomaly.pkl")
risk = load_pickle("risk.pkl")
assert anom["features"] == features and risk["features"] == features, "feature list changed: retrain"
X = df[features].to_numpy()
df["score"] = -anom["model"].score_samples(X)
df["risk"] = risk["model"].predict_proba(X)[:, 1]
df["alert_raw"] = df["score"] >= anom["threshold"]
df = df.sort_values(["run_id", "machine", "t_end"]).reset_index(drop=True)
# Sustained: this window and the previous SUSTAIN - 1 windows of the same machine are all over.
g = df.groupby(["run_id", "machine"])["alert_raw"]
df["alert"] = g.transform(lambda s: s.rolling(SUSTAIN, min_periods=SUSTAIN).sum() == SUSTAIN)

base = pd.read_csv(OUT / "baseline_test.csv")
base_at = base.rename(columns={"t": "t_end", "alarm": "baseline"})
df = df.merge(base_at, on=["run_id", "machine", "t_end"], how="left")
df["baseline"] = df["baseline"].fillna(0).astype(bool)
raw = pd.read_csv(DATA / "test.csv", usecols=["run_id", "t", "machine", "run_state", "cause_machine"])
raw["cause_machine"] = raw["cause_machine"].fillna("")

kind = dict(zip(runs["run_id"], runs["kind"]))
df["kind"] = df["run_id"].map(kind)
own = df["run_fault"] != ""


def prf(pred: pd.Series, truth: pd.Series) -> dict:
    tp = int((pred & truth).sum()); fp = int((pred & ~truth).sum())
    fn = int((~pred & truth).sum()); tn = int((~pred & ~truth).sum())
    p = tp / (tp + fp) if tp + fp else 0.0
    r = tp / (tp + fn) if tp + fn else 0.0
    return {"precision": p, "recall": r, "f1": 2 * p * r / (p + r) if p + r else 0.0,
            "confusion": {"tp": tp, "fp": fp, "fn": fn, "tn": tn}}


def summary(values: list[float]) -> dict:
    if not values:
        return {"median": None, "p10": None, "values": []}
    a = np.array(values, dtype=float)
    return {"median": float(np.median(a)), "p10": float(np.percentile(a, 10)), "values": [float(v) for v in a]}


def first_model_alert(run_id: str, machine: str, after: float) -> float | None:
    w = df[(df["run_id"] == run_id) & (df["machine"] == machine) & (df["t_end"] >= after) & df["alert"]]
    return float(w["t_end"].iloc[0]) if len(w) else None


def first_baseline_alarm(run_id: str, machine: str, after: float) -> float | None:
    b = base[(base["run_id"] == run_id) & (base["machine"] == machine) & (base["t"] >= after) & (base["alarm"] == 1)]
    return float(b["t"].iloc[0]) if len(b) else None


def episodes(flags: pd.Series) -> int:
    f = flags.astype(int).to_numpy()
    return int(f[0] + np.sum(np.diff(f) == 1)) if len(f) else 0


# ---- Gradual faults: window level --------------------------------------------------------------
sudden_or_dropout_machine = own & df["mode"].isin(["sudden"]) | own & (df["run_fault"] == "sensor_dropout")
win = df[~sudden_or_dropout_machine & (df["state"] != "failed")]
truth = win["state"] == "degrading"
window_level = {"n_windows": int(len(win)), "positives": int(truth.sum()),
                "model": prf(win["alert"], truth), "baseline": prf(win["baseline"], truth)}

# ---- Gradual faults: events and lead times -----------------------------------------------------
gradual = runs[runs["mode"] == "gradual"]
events = []
for r in gradual.itertuples():
    onset, fail_at = float(r.onset), float(r.fail_at)
    ta = first_model_alert(r.run_id, r.machine, onset)
    tb = first_baseline_alarm(r.run_id, r.machine, onset)
    others = raw[(raw["run_id"] == r.run_id) & (raw["machine"] != r.machine)
                 & raw["run_state"].isin(CASCADE_STATES) & (raw["cause_machine"] == r.machine)]
    t_cascade = float(others["t"].min()) if len(others) else None
    events.append({"run_id": r.run_id, "machine": r.machine, "machine_type": r.machine_type,
                   "fault_type": r.fault_type, "onset": onset, "fail_at": fail_at, "t_cascade": t_cascade,
                   "model_alert": ta, "baseline_alert": tb})
ev = pd.DataFrame(events)


def detected(col: str) -> pd.Series:
    return ev[col].notna() & (ev[col] < ev["fail_at"])


def lead_block(col: str) -> dict:
    d = detected(col)
    plant = [c - a for a, c, ok in zip(ev[col], ev["t_cascade"], d) if ok and pd.notna(c)]
    return {"detected": int(d.sum()), "recall": float(d.mean()) if len(ev) else 0.0,
            "lead_time": summary(list(ev.loc[d, "fail_at"] - ev.loc[d, col])),
            "plant_lead_time": summary(plant)}


def by_group(key: str) -> list[dict]:
    rows = []
    for k, sub in ev.groupby(key):
        idx = sub.index
        w = win[(win["machine_type" if key == "machine_type" else "run_fault"] == k) & (win["state"] == "degrading")]
        rows.append({key: k, "n_events": int(len(sub)),
                     "model": float(detected("model_alert")[idx].mean()),
                     "baseline": float(detected("baseline_alert")[idx].mean()),
                     "n_windows": int(len(w)),
                     "model_windows": float(w["alert"].mean()) if len(w) else None,
                     "baseline_windows": float(w["baseline"].mean()) if len(w) else None})
    return rows


# ---- False alarms on healthy runs (plant level, monitored time t >= first full window) ---------
t0 = int(df["t_end"].min())
healthy_ids = runs.loc[runs["kind"] == "healthy", "run_id"]
hw = df[df["run_id"].isin(healthy_ids)]
hb = base[base["run_id"].isin(healthy_ids) & (base["t"] >= t0)]
run_len = int(raw["t"].max()) + 1
plant_days = len(healthy_ids) * (run_len - t0) / 1440
false_alarms = {
    "plant_sim_days": plant_days, "healthy_runs": int(len(healthy_ids)),
    "model": sum(episodes(s) for _, s in hw.groupby(["run_id", "machine"])["alert"]) / plant_days,
    "baseline": sum(episodes(s) for _, s in hb.groupby(["run_id", "machine"])["alarm"]) / plant_days,
}

# ---- Risk model --------------------------------------------------------------------------------
rw = df[risk_windows(df, runs)]
risk_metrics = {"roc_auc": float(roc_auc_score(rw["fail_120"], rw["risk"])),
                "pr_auc": float(average_precision_score(rw["fail_120"], rw["risk"])),
                "n_windows": int(len(rw)), "positives": int(rw["fail_120"].sum()),
                "positive_rate": float(rw["fail_120"].mean()), "horizon": HORIZON}

# ---- Sudden faults: detection delay (no lead time: they cannot be predicted) -------------------
sudden_rows = []
for r in runs[runs["mode"] == "sudden"].itertuples():
    fail_at = float(r.fail_at)
    ta = first_model_alert(r.run_id, r.machine, float(r.onset))
    tb = first_baseline_alarm(r.run_id, r.machine, float(r.onset))
    sudden_rows.append({"run_id": r.run_id, "machine": r.machine, "fault_type": r.fault_type, "fail_at": fail_at,
                        "model_delay": None if ta is None else ta - fail_at,
                        "baseline_delay": None if tb is None else tb - fail_at})


def delay_block(col: str) -> dict:
    vals = [x[col] for x in sudden_rows if x[col] is not None]
    return {"flagged": len(vals), "delay": summary(vals)}


sudden = {"n_runs": len(sudden_rows), "model": delay_block("model_delay"), "baseline": delay_block("baseline_delay"),
          "runs": sudden_rows}

# ---- Episodic faults: should not raise a sustained alert --------------------------------------
episodic = {}
for f in ["shock", "sensor_dropout"]:
    ids = runs[runs["fault_type"] == f]
    m = [bool(df[(df["run_id"] == r.run_id) & (df["machine"] == r.machine)]["alert"].any()) for r in ids.itertuples()]
    b = [bool(base[(base["run_id"] == r.run_id) & (base["machine"] == r.machine)]["alarm"].any()) for r in ids.itertuples()]
    episodic[f] = {"n_runs": int(len(ids)), "model_alerted": int(sum(m)), "baseline_alerted": int(sum(b))}

importances = sorted(({"name": n, "importance": float(v)} for n, v in zip(features, risk["model"].feature_importances_)),
                     key=lambda x: -x["importance"])

metrics = {
    "generated": dt.date.today().isoformat(),
    "label": "on simulated held-out runs",
    "units": "sim-minutes (1 sample = 1 sim-minute)",
    "setup": {"test_seeds": [int(runs["seed"].min()), int(runs["seed"].max())],
              "test_runs": runs["kind"].value_counts().to_dict(), "sustain_windows": SUSTAIN,
              "anomaly_threshold": anom["threshold"], "risk_horizon": HORIZON,
              "alert_rule": f"anomaly score at or above the threshold in {SUSTAIN} consecutive windows",
              "baseline_rule": "fixed vibration and temperature limits with 5-sample persistence (src/sim/baseline-alarm.ts)"},
    "gradual": {"window_level": window_level,
                "events": {"n": int(len(ev)), "model": lead_block("model_alert"), "baseline": lead_block("baseline_alert")},
                "false_alarms_per_day": false_alarms, "risk": risk_metrics,
                "recall_by_fault_type": by_group("fault_type"), "recall_by_machine_type": by_group("machine_type"),
                "event_list": ev.replace({np.nan: None}).to_dict("records")},
    "sudden": sudden,
    "episodic": episodic,
    "feature_importances": importances,
}
write_json(OUT / "metrics.json", metrics)
save_figures(metrics, rw)

wl, e = window_level, metrics["gradual"]["events"]
print("on simulated held-out runs")
print(f"window P/R/F1   model {wl['model']['precision']:.3f}/{wl['model']['recall']:.3f}/{wl['model']['f1']:.3f}   "
      f"baseline {wl['baseline']['precision']:.3f}/{wl['baseline']['recall']:.3f}/{wl['baseline']['f1']:.3f}")
print(f"event recall    model {e['model']['recall']:.2f}  baseline {e['baseline']['recall']:.2f}  (n={e['n']})")
print(f"lead median     model {e['model']['lead_time']['median']}  baseline {e['baseline']['lead_time']['median']}")
print(f"false alarms/d  model {false_alarms['model']:.2f}  baseline {false_alarms['baseline']:.2f}")
print(f"risk            ROC-AUC {risk_metrics['roc_auc']:.3f}  PR-AUC {risk_metrics['pr_auc']:.3f}")
print(f"sudden flagged  model {sudden['model']['flagged']}/{sudden['n_runs']}  baseline {sudden['baseline']['flagged']}/{sudden['n_runs']}")
for row in metrics["gradual"]["recall_by_machine_type"]:
    print(f"  {row['machine_type']:<11} events {row['n_events']}  model {row['model']:.2f}  baseline {row['baseline']:.2f}  "
          f"windows model {row['model_windows'] if row['model_windows'] is None else round(row['model_windows'], 2)}")
