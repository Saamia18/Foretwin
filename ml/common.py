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
