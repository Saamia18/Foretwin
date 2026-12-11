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

## External check (`npm run ml:external`, separate from the chain)

A small-sample check on real data: the MetroPT-3 air compressor (UCI dataset 791, CC BY 4.0; Davari et al. 2021, Veloso et al. 2022). Put `MetroPT3(AirCompressor).csv` and `Data Description_Metro.pdf` in `ml/external/` (git-ignored; nothing is downloaded). `gen-external.ts` measures the sampling interval, resamples to 1 minute and computes features with `src/ml/features.ts`; `external_check.py` labels windows from the four failure reports only, trains on February, tests on March onwards and writes the `external` block of `public/models/metrics.json` (shown as "v1: fixed baseline"). `external_v2.py` ("v2: adaptive baseline", designed after seeing v1, so exploratory) adds compressor duty features from COMP, normalises every feature by its median and MAD over the 14 days ending 7 days before each window (reference within 3 days of a reported failure left out) and writes `external_v2`. `npm run ml` keeps that block.

## SKAB check (`npm run ml:skab`, separate from the chain)

A second small-sample check on real data: the Skoltech Anomaly Benchmark (SKAB v0.9; Katser and Kozitsin 2020, doi:10.34740/KAGGLE/DSV/1693952; GPL v3.0), a laboratory water-pump testbed, one machine, about one sample per second, one induced anomaly per CSV. Extract the repository to `ml/external/skab/SKAB-master/` (git-ignored; nothing is downloaded). `gen-skab.ts` keeps the recorded rows (no resampling), splits files deterministically (sorted by folder and numeric name; index mod 4 = 3 test, = 2 validation, else train) and computes features with `src/ml/features.ts`; `skab_check.py` fits the Isolation Forest and a fixed-threshold baseline on normal train windows, thresholds on validation, scores the test files once and writes `external_skab`. It reports detection delay, never lead time. `skab_v2.py` ("v2: per-file calibration", designed after seeing v1, so exploratory) normalises each feature by its median and MAD over the first K rows of the same file (K = 100, the largest round number below the earliest anomaly start in the train and validation files), scores only windows after that and writes `external_skab_v2`. `npm run ml` keeps both blocks.
