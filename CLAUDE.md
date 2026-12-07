# Foretwin: Live Data Twin (Smart Manufacturing Intelligence)

Mini project BAD586, Dept. of AI & Data Science. Foretwin is a browser-based, interactive 3D digital twin of a small factory floor. It is fed by SIMULATED sensor data and adds ML anomaly detection, failure prediction, energy analysis, a what-if lab and a guided training mode. No hardware in this phase. The data interface must stay swappable for a real feed later.

Tagline: "See trouble before it stops the line."

## Rules that never bend
1. **Honesty.** All data is simulated. A pill saying "All data is simulated" is visible on every screen. Never claim real-world accuracy. Every metric shown in the UI is read from `public/models/metrics.json`, written by the Python scripts. Never hard-code, round up or invent a metric. If the file is missing, show "Model not trained yet" and how to run `npm run ml`.
2. **One simulator.** The simulation lives in `src/sim` as pure, seeded TypeScript (no React, no `Math.random`, no `Date.now`). The same code runs live in the browser and headless to generate datasets. Python never re-implements it.
3. **One feature definition.** Windowed features live in `src/ml/features.ts` and are computed by the same code for training data and live data. Python trains on the exported feature CSVs.
4. **Browser models are the exported Python models.** Trained in scikit-learn, exported to JSON, evaluated in TypeScript, with a parity test (max absolute difference < 1e-6 against scikit-learn on a fixture file).
5. **Advisory only.** Alerts and recommendations never control anything.
6. **Training mode is a thin layer** on the same engine. UI copy says "training mode", "levels" and "assessment". Never "game", "boss" or "XP".
7. **Fully offline at runtime.** No CDN, no external fonts, no downloaded HDRIs or 3D models. Geometry is procedural, sound is synthesised, fonts come from @fontsource packages.

## Stack
React 18, TypeScript (strict), Vite, three + @react-three/fiber (v8) + @react-three/drei (v9), Tailwind CSS 3.4 (theme read from CSS variables), zustand, lucide-react, Web Audio API, hand-written canvas charts, Vitest, tsx, Playwright (screenshots only). Python 3.10+ with pandas, numpy, scikit-learn and matplotlib in `ml/`. Ask before adding any other dependency.

Scripts: `dev`, `build`, `typecheck`, `test`, `gen:data`, `gen:features`, `ml` (data, features, train, evaluate, export), `qa:shots`.

## Layout
```
src/sim/        simulator (pure TS) and its tests
src/ml/         features.ts, anomaly.ts, risk.ts, monitor.ts (browser inference)
src/three/      scene, machines, camera, minimap
src/ui/         components and pages (twin, learn, energy, lab, model, about, kit)
src/learn/      level definitions, quiz data, step engine, progress store
src/audio/      Web Audio engine
src/content/    references.ts, glossary.ts, recommendations.ts
src/styles/     tokens.css
ml/             Python: train, evaluate, export (data/ and out/ are git-ignored)
scripts/        gen-dataset.ts, gen-features.ts, qa-shots.mjs
public/models/  anomaly.json, risk.json, features.json, metrics.json (generated)
docs/           sim-spec.md, VIVA.md
```

## Design system: cream beige light
Calm editorial dashboard on the outside, a tactile toy-diorama in the middle. Light theme only.

- **Tokens** (CSS variables in `src/styles/tokens.css`): canvas `#F5EEDC`, panel `#FFFBF2`, inset `#FAF4E6`, line `#E3D8C0`, ink `#2E2A24`, muted `#6F6757`, faint `#9A917E`. Status: ok/sage `#8A9A6B`, warn/mustard `#D8A24A`, crit/terracotta `#C8643B`. Primary action = terracotta with ivory text. Chart traces: temperature terracotta, vibration `#4F6D7A`, pressure sage, energy mustard.
- **Never rely on colour alone.** Every status has an icon and a text label as well as a colour. Text contrast is at least 4.5:1.
- **Type:** Fraunces for headings and the wordmark, DM Sans for body, JetBrains Mono for numbers (tabular-nums). Scale 12 / 14 / 16 / 20 / 28 / 40.
- **Shape:** 14px card radius, pill buttons and badges, 1px `line` borders, soft warm shadow `0 1px 2px rgba(46,42,36,.06), 0 8px 24px rgba(46,42,36,.08)`. Spacing on a 4-point scale. No pure black or white, no neon, no heavy gradients.
- **Motion:** 200 to 350 ms ease-out, hover lift of 2px, honour `prefers-reduced-motion`.
- **3D look:** scene background and fog equal the canvas colour so the scene melts into the page. Matte clay materials (roughness 0.85 to 0.95, metalness near 0), rounded low-poly forms, machine bodies in ivory and sand with terracotta accents. One warm directional light with soft shadows (mapSize 1024) plus hemisphere fill and ContactShadows. The floor is a thick rounded slab like a diorama base. Status shows as an LED and glow ring (sage / mustard / terracotta). Heat tints hot parts from cream through amber to terracotta. Camera FOV 35 to 40, OrbitControls with damping, distance and polar-angle limits. `dpr` in [1, 1.75]. Budget: under 150 draw calls, 60 fps on an integrated GPU. No post-processing.

## Simulation spec (summary; full detail goes in `docs/sim-spec.md`)
- **Line, upstream to downstream:** M1 Air compressor, M2 Coolant pump, M3 Drive motor, M4 Gearbox. If a machine is failed or stopped, everything downstream gets throughput 0.
- **Channels on every machine:** temperature (C), vibration RMS (mm/s), pressure (bar; oil or line pressure for motor and gearbox), energy (kW), plus load (0 to 1) as the driver.
- **Time:** 1 sim-minute per sample. Live default is 1 sample per real second, speeds 1x / 5x / 30x of that, plus pause.
- **Faults:** bearing_wear (gradual), overheating, pressure_drop, overload, sensor_dropout, shock (a transient that must NOT raise an alert).
- **Ground truth per sample:** state (healthy | degrading | failed), fault_type, time_to_failure in samples (empty if none).
- **Seeds:** training 1 to 200, test 1001 to 1060, never overlapping.

## ML spec (summary)
- Window 60 samples, stride 5. Features per machine and channel: mean, std, rms, peak, kurtosis, slope, plus temperature-vibration correlation. Features are normalised by each machine's nominal baseline in config, so one shared model works. Document the choice in `docs/sim-spec.md`.
- **Anomaly:** IsolationForest(n_estimators=100, max_samples=256, random_state=42) trained on healthy windows only. Score 0 to 1, higher = more anomalous, `s = 2^(-E[h]/c)` as in Liu, Ting and Zhou (2008). Alert threshold = 99th percentile of healthy validation scores.
- **Risk:** RandomForestClassifier (at most 60 trees, depth at most 8, balanced class weights) estimating P(failure within the next 120 samples).
- **Baseline to beat:** fixed thresholds on vibration and temperature with persistence.
- **Report:** precision, recall, F1; false alarms per sim-day on healthy runs; detection lead time (median and 10th percentile); ROC-AUC and PR-AUC for risk; confusion matrix; baseline vs model; feature importances. All on held-out seeds. Label everything "on simulated held-out runs".
- **Time-to-threshold:** trend fit on a health index, always labelled "illustrative estimate, not remaining useful life".

## Training mode levels
1 Meet the Twin, 2 Clean the Signal, 3 Spot the Anomaly, 4 Predict the Failure, 5 Energy Detective, 6 What-If Lab, then a final assessment (Shift Manager). Every level: hook, explore in 3D, try it, three-question quiz, recap card, and an "Under the hood" panel with the real method and a reference. Content lives in data files under `src/learn/`. Keep explanations short and accurate. Do not state anything the simulation does not show.

## Quality bar for every task
- `npm run typecheck && npm run build && npm test` pass.
- Run `npm run qa:shots`, then LOOK at the screenshots (1440x900 and 390x844). Fix overlap, clipping, low contrast and ugly 3D before saying done. Do at least two refinement passes on anything visual.
- No console errors or warnings.
- Pure logic gets unit tests. Keep files focused (aim under about 300 lines).
- Commit after each task with a clear message.

## Working style
- For big tasks, give a short plan first, then implement.
- Do not rewrite unrelated files. Ask before adding dependencies.
- When unsure how something looks, screenshot it and iterate instead of guessing.
- State what you could not verify (for example "not tested on a real phone").

## References (use short citations in the UI, full ones on the About page)
- Errandonea, Beltran, Arrizabalaga (2020). Digital Twin for Maintenance: A Literature Review. Computers in Industry 123, 103316. doi:10.1016/j.compind.2020.103316
- van Dinter, Tekinerdogan, Catal (2022). Predictive Maintenance Using Digital Twins: A Systematic Literature Review. Information and Software Technology 151, 107008. doi:10.1016/j.infsof.2022.107008
- Zhong, Xia, Zhu, Duan (2023). Overview of Predictive Maintenance Based on Digital Twin Technology. Heliyon 9(4), e14534. doi:10.1016/j.heliyon.2023.e14534
- Soori, Arezoo, Dastres (2023). Digital Twin for Smart Manufacturing: A Review. Sustainable Manufacturing and Service Economics 2, 100017. doi:10.1016/j.smse.2023.100017
- Chen, Fu, Zheng, Tao, Liu (2023). The Advance of Digital Twin for Predictive Maintenance: The Role and Function of Machine Learning. Journal of Manufacturing Systems 71, 581-594. doi:10.1016/j.jmsy.2023.10.010
- Ben Hnaien, Gascard, Simeu-Abazi, Dhouibi (2025). A Literature Review: Application of AI for Predictive Maintenance in Digital Twins Across Various Industries. IEEE SSD 2025. doi:10.1109/SSD64182.2025.10989914
- Liu, Ting, Zhou (2008). Isolation Forest. IEEE ICDM 2008.
