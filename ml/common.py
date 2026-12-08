"""Shared paths and loaders. Features come from src/ml/features.ts via `npm run gen:features`."""
from __future__ import annotations

import json
import pickle
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "ml" / "data"
OUT = ROOT / "ml" / "out"
MODELS = ROOT / "public" / "models"
OUT.mkdir(parents=True, exist_ok=True)

# Must match LABEL_COLS in scripts/gen-features.ts; every column after these is a feature.
LABEL_COLS = [
    "run_id", "seed", "run_kind", "machine", "machine_type", "t_end",
    "state", "fail_120", "ttf", "fault_type", "run_fault", "mode", "cause_machine", "run_state", "onset", "fail_at",
    "running_frac",
]
SEED = 42
HORIZON = 120
# Validation runs for the alert threshold: every fifth training seed. Never a test seed.
def is_validation_seed(seed: int) -> bool:
    return seed % 5 == 0


def load_features(split: str) -> tuple[pd.DataFrame, list[str]]:
    path = DATA / f"features_{split}.csv"
    if not path.exists():
        raise SystemExit(f"Missing {path}. Run: npm run gen:features")
    df = pd.read_csv(path, dtype={"fault_type": str, "run_fault": str, "mode": str, "cause_machine": str})
    for c in ["fault_type", "run_fault", "mode", "cause_machine"]:
        df[c] = df[c].fillna("")
    features = [c for c in df.columns if c not in LABEL_COLS]
    return df, features


def load_runs(split: str) -> pd.DataFrame:
    runs = pd.read_csv(DATA / f"{split}_runs.csv", dtype={"machine": str, "fault_type": str, "mode": str})
    for c in ["machine", "machine_type", "fault_type", "mode"]:
        runs[c] = runs[c].fillna("")
    return runs


def healthy_windows(df: pd.DataFrame) -> pd.Series:
    """Windows of a machine behaving normally: state 'healthy' and running, starved or blocked (a machine
    that is merely starved or blocked is behaving normally). Tripped windows (quality hold, low air,
    operator stop) and the machine carrying an episodic fault are left out."""
    return (df["state"] == "healthy") & df["run_state"].isin(["running", "starved", "blocked"]) & (df["mode"] != "episodic")


def risk_windows(df: pd.DataFrame, runs: pd.DataFrame) -> pd.Series:
    """Healthy runs and gradual-fault runs, every machine, excluding windows after a failure."""
    keep = set(runs.loc[(runs["kind"] == "healthy") | (runs["mode"] == "gradual"), "run_id"])
    return df["run_id"].isin(keep) & (df["state"] != "failed")


def save_pickle(obj, name: str) -> None:
    with open(OUT / name, "wb") as f:
        pickle.dump(obj, f)


def load_pickle(name: str):
    path = OUT / name
    if not path.exists():
        raise SystemExit(f"Missing {path}. Run the training step first (npm run ml)")
    with open(path, "rb") as f:
        return pickle.load(f)


def write_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=1) + "\n", encoding="utf-8")


# ---- v2 anomaly model helpers ------------------------------------------------------------------
def anomaly_features(features: list[str]) -> list[str]:
    """The anomaly model leaves out the kurtosis features (heavy-tailed and noisy on 60 samples)."""
    return [f for f in features if not f.endswith("_kurt")]


def is_running(df: pd.DataFrame) -> pd.Series:
    """A window is scored by the running forest only if the machine was running in every sample."""
    return df["running_frac"] >= 1.0


def sustained(df: pd.DataFrame, col: str, n: int) -> pd.Series:
    """True where `col` holds in this window and the previous n - 1 windows of the same run and machine.
    df must be sorted by run_id, machine, t_end."""
    g = df.groupby(["run_id", "machine"], sort=False)[col]
    return g.transform(lambda s: s.astype(int).rolling(n, min_periods=n).sum() == n).astype(bool)


def score_anomaly(anom: dict, df: pd.DataFrame):
    """Score with the running or idle forest and compare with that regime's per-type threshold."""
    import numpy as np
    X = df[anom["features"]].to_numpy()
    run = is_running(df).to_numpy()
    score = np.zeros(len(df))
    thr = np.zeros(len(df))
    for regime, mask in (("running", run), ("idle", ~run)):
        if mask.any():
            score[mask] = -anom[regime]["model"].score_samples(X[mask])
            t = anom[regime]["thresholds"]
            thr[mask] = df.loc[mask, "machine_type"].map(lambda k: t.get(k, anom[regime]["default"])).to_numpy()
    return score, thr


def window_eval_mask(df: pd.DataFrame) -> pd.Series:
    """Windows used for window-level precision and recall: drops the root machine of sudden-fault runs,
    the machine with a sensor dropout, and windows after a failure."""
    own = df["run_fault"] != ""
    drop = own & (df["mode"] == "sudden") | own & (df["run_fault"] == "sensor_dropout")
    return ~drop & (df["state"] != "failed")


def prf(pred: pd.Series, truth: pd.Series) -> dict:
    tp = int((pred & truth).sum()); fp = int((pred & ~truth).sum())
    fn = int((~pred & truth).sum()); tn = int((~pred & ~truth).sum())
    p = tp / (tp + fp) if tp + fp else 0.0
    r = tp / (tp + fn) if tp + fn else 0.0
    return {"precision": p, "recall": r, "f1": 2 * p * r / (p + r) if p + r else 0.0,
            "confusion": {"tp": tp, "fp": fp, "fn": fn, "tn": tn}}


def attach_baseline(df: pd.DataFrame, split: str) -> pd.DataFrame:
    """Baseline alarm state at each window's last sample (from scripts/eval-baseline.ts)."""
    base = pd.read_csv(OUT / f"baseline_{split}.csv").rename(columns={"t": "t_end", "alarm": "baseline_raw"})
    df = df.merge(base, on=["run_id", "machine", "t_end"], how="left")
    df["baseline_raw"] = df["baseline_raw"].fillna(0).astype(bool)
    return df
