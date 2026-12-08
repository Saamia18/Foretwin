# ml

Python (3.10+, pandas, numpy, scikit-learn, matplotlib) trains on the feature CSVs that `src/ml/features.ts` produces, evaluates on held-out seeds and exports models and `metrics.json` to `public/models/`. Python never re-implements the simulator, the features or the baseline alarm. `data/`, `out/` (except `out/parity.json`) and `.venv/` are git-ignored.

## Setup (once)

```
python -m venv ml/.venv
ml/.venv/Scripts/python -m pip install -r ml/requirements.txt    # Windows
ml/.venv/bin/python -m pip install -r ml/requirements.txt        # macOS / Linux
```

`npm run ml` uses `ml/.venv` if it exists, otherwise `python` from PATH.

## The chain (`npm run ml`, stops on the first error)

1. `gen-dataset.ts`: raw runs, training seeds 1-200 and test seeds 1001-1060
2. `gen-features.ts`: windowed features (window 60, stride 5), `ml/data/features_*.csv`
3. `eval-baseline.ts`: the fixed-threshold baseline over the test runs, `ml/out/baseline_test.csv`
4. `train_anomaly.py`: v2 anomaly model: a running-window IsolationForest plus an idle-check forest (kurtosis features left out), thresholds = 99th percentile of healthy validation scores per machine type, persistence N chosen on validation F1 and applied to the baseline too. v1 metrics are kept in `ml/v1_metrics.json` and merged into `metrics.json` as `v1`
5. `train_risk.py`: RandomForest, P(failure within 120 samples), healthy and gradual-fault runs
6. `evaluate.py`: `ml/out/metrics.json` and `ml/out/figures/*.png`, all on the held-out test seeds
7. `eval-rootcause.ts` (when it exists): `ml/out/rootcause.json`
8. `export_models.py`: `public/models/{anomaly,risk,features,metrics}.json` and `ml/out/parity.json`
