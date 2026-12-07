# src/ml

Browser-side ML. `features.ts` (the single windowed feature definition, used for training and live data), `anomaly.ts` (IsolationForest inference), `risk.ts` (RandomForest inference) and `monitor.ts` (ties them to the live stream). Models are the JSON exports from `ml/`, checked by a parity test.
