# src/ml

Browser-side ML. `features.ts` (the single windowed feature definition, used for training and live data), `anomaly.ts` (IsolationForest inference), `risk.ts` (RandomForest inference) and `monitor.ts` (ties them to the live stream). Models are the JSON exports from `ml/`, checked by a parity test.

## Live monitor (monitor.ts, alerts.ts, explain.ts, trend.ts, rootcause.ts)

- **Per sample** (1 per real second at 1x): latest 60-sample window per machine, features from `features.ts`, anomaly score (running forest, or the idle check), risk. Only observed readings and run states go in, never ground truth.
- **Shock guard:** one isolated vibration transient (a single run of at most 2 samples above median + 8 MAD) is dropped from the window before scoring. Repeated impulses (pitting, cavitation) are kept. A lone early impulse looks like a shock, so impulsive faults can be flagged slightly later.
- **Alert levels:** Watch at score/threshold >= 0.95 or risk >= 0.25; Warning at score >= threshold (the evaluated alert threshold); Critical at score >= threshold and risk >= 0.5. One level at a time, 15 consecutive samples to escalate (3 windows x stride 5, as evaluated), 30 to step down, with clearing limits x 0.9. Starved, blocked or tripped machines hold their level.
- **Explanations:** top three signals by deviation from the machine's healthy baseline (mean and std of its healthy training windows, exported to `features.json` by `ml/export_models.py`).
- **Time-to-threshold:** straight-line fit to a health index (worst channel's position from nominal to its fixed limit) over 40 samples; only with a clear rising trend (R^2 >= 0.6) while the machine is alerting and running. Labelled "illustrative estimate, not remaining useful life".
- **Root cause:** own evidence + machines explained through the graph + earliness, minus a penalty when an earlier abnormal supplier explains it. Starved or blocked-only machines explain nothing. `scripts/eval-rootcause.ts` scores it on the held-out cascade runs (ml/out/rootcause.json, copied into metrics.json).
