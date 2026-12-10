# Foretwin: Live Data Twin (Smart Manufacturing Intelligence)

Mini project BAD586, Dept. of AI & Data Science. Foretwin is a browser-based, interactive 3D digital twin of one industrial plant: a simplified beverage bottling plant with 9 machines, 36 sensor channels and 11 connections. You can watch the product being mixed, chilled, filled, capped, labelled and packed. When a machine fails you can watch the failure spread: starved machines idle, bottles queue up and the line backs up. It is fed by SIMULATED sensor data and adds ML anomaly detection, failure prediction, root-cause hints, energy analysis, a what-if lab and a guided training mode. No hardware in this phase, because a plant-wide twin of interacting machines is a software problem that a single bench rig cannot show. The data interface must stay swappable for a real feed later.

Tagline: "See trouble before it stops the line."

## Rules that never bend
1. **Honesty.** All data is simulated. There is no "All data is simulated" pill in the top bar (removed at the owner's request); the About page, Model page, Energy page, exports and Demo Mode still say the data is simulated. Never claim real-world accuracy. Every metric shown in the UI is read from `public/models/metrics.json`, produced by the `npm run ml` chain. Never hard-code, round up or invent a metric. If the file is missing, show "Model not trained yet" and how to run `npm run ml`. The plant is a simplified illustration, not a validated model of any real plant, and the About page says so.
2. **One simulator.** The simulation lives in `src/sim` as pure, seeded TypeScript (no React, no `Math.random`, no `Date.now`). The same code runs live in the browser and headless to generate datasets. Python never re-implements it.
3. **One feature definition.** Windowed features live in `src/ml/features.ts` and are computed by the same code for training data and live data. Python trains on the exported feature CSVs.
4. **Browser models are the exported Python models.** Trained in scikit-learn, exported to JSON, evaluated in TypeScript, with a parity test (max absolute difference < 1e-6 against scikit-learn on a fixture file).
5. **Advisory only.** Alerts and recommendations never control anything.
6. **Training mode is a thin layer** on the same engine. UI copy says "training mode", "levels" and "assessment". Never "game", "boss" or "XP".
7. **Fully offline at runtime.** No CDN, no external fonts, no downloaded HDRIs or 3D models. Geometry is procedural, sound is synthesised, fonts come from @fontsource packages.
8. **Visuals come from the simulator.** Every animation (machine speeds, liquid levels, bottle queues, starved and blocked markers) is computed from simulator state: `run_state`, `throughput` (0 to 1) and each edge's `fill` (0 to 1). No separate animation logic that could disagree with the numbers.

## Stack
React 18, TypeScript (strict), Vite, three + @react-three/fiber (v8) + @react-three/drei (v9), Tailwind CSS 3.4 (theme read from CSS variables), zustand, lucide-react, Web Audio API, hand-written canvas charts, Vitest, tsx, Playwright (screenshots only). Python 3.10+ with pandas, numpy, scikit-learn and matplotlib in `ml/`. Ask before adding any other dependency.

Scripts: `dev`, `build`, `typecheck`, `test`, `gen:data`, `gen:features`, `ml` (data, features, train, evaluate, root-cause evaluation, export), `qa:shots`.

## Layout
```
src/sim/        simulator (pure TS): config, graph, machines, faults, factory, and tests
src/ml/         features.ts, anomaly.ts, risk.ts, monitor.ts, rootcause.ts (browser inference)
src/three/      scene, machines, process visuals (bottle flow, liquids, streams), camera, minimap
src/ui/         components and pages (twin, learn, energy, lab, model, about, kit)
src/learn/      level definitions, quiz data, step engine, progress store
src/audio/      Web Audio engine
src/content/    references.ts, glossary.ts, recommendations.ts
src/styles/     tokens.css
ml/             Python: train, evaluate, export (data/ and out/ are git-ignored)
scripts/        gen-dataset.ts, gen-features.ts, eval-rootcause.ts, qa-shots.mjs
public/models/  anomaly.json, risk.json, features.json, metrics.json (generated)
docs/           sim-spec.md, VIVA.md
```

## Design system: cream beige light
Calm editorial dashboard on the outside, a tactile toy-diorama in the middle. Light theme only.

- **Tokens** (CSS variables in `src/styles/tokens.css`): canvas `#F5EEDC`, panel `#FFFBF2`, inset `#FAF4E6`, line `#E3D8C0`, ink `#2E2A24`, muted `#6F6757`, faint `#9A917E`. Status: ok/sage `#8A9A6B`, warn/mustard `#D8A24A`, crit/terracotta `#C8643B`. Primary action = terracotta with ivory text. Chart traces: temperature terracotta, vibration `#4F6D7A`, pressure sage, energy mustard.
- **Process colours (never used for status):** product liquid dusty teal `#6FA3A0`, chilled water pale blue `#A9C7D6`, bottle glass translucent pale sage-grey, caps warm dark `#4A4339`, labels ivory with an ink-blue `#4F6D7A` band, cartons sand `#D9C9A8`. Warm product (when the chiller fails) shifts the teal towards peach.
- **Never rely on colour alone.** Every status has an icon and a text label as well as a colour. Text contrast is at least 4.5:1.
- **Type:** Fraunces for headings and the wordmark, DM Sans for body, JetBrains Mono for numbers (tabular-nums). Scale 12 / 14 / 16 / 20 / 28 / 40.
- **Shape:** 14px card radius, pill buttons and badges, 1px `line` borders, soft warm shadow `0 1px 2px rgba(46,42,36,.06), 0 8px 24px rgba(46,42,36,.08)`. Spacing on a 4-point scale. No pure black or white, no neon, no heavy gradients.
- **Motion:** 200 to 350 ms ease-out, hover lift of 2px, honour `prefers-reduced-motion`.
- **3D look:** scene background and fog equal the canvas colour so the scene melts into the page. Matte clay materials (roughness 0.85 to 0.95, metalness near 0), rounded low-poly forms, machine bodies in ivory and sand with terracotta accents. One warm directional light with soft shadows (mapSize 1024) plus hemisphere fill and ContactShadows. The floor is a thick rounded slab like a diorama base. Status shows as an LED and glow ring (sage / mustard / terracotta). Camera FOV 35 to 40, OrbitControls with damping, distance and polar-angle limits. `dpr` in [1, 1.75]. Budget: under 180 draw calls including shadow passes. Instance everything repeated (bottles, caps, labels, filling valves, flow beads) with InstancedMesh or Points, merge geometry per material, and aim for 8 draw calls or fewer per machine. 60 fps on an integrated GPU. No post-processing.

## Process visuals (the signature feature; all driven by simulator state)
The scene must show what each machine actually does, so the failure cascade is visible, not just a number.
- **M1 Syrup mixer:** a tank with a clear window, product liquid whose level follows the tank buffer, a rotating paddle agitator, swirl streaks on the surface, water and syrup streams pouring in. Blocked means tank full: inflow stops, agitator keeps turning.
- **M2 Transfer pump:** product beads flowing through the pipe from the mixer, through the heat exchanger, to the filler bowl. Cavitation shows as irregular beads and small bubbles. Stopped beads freeze.
- **M3 Chiller:** compressor, a condenser fan that visibly spins, a chilled-water loop of pale blue beads circulating through the heat exchanger, a frost tint on the exchanger when healthy. When it fails the loop slows, the frost fades and the product beads after the exchanger warm from teal towards peach.
- **M4 Rotary filler:** a carousel of 16 filling stations turning, a central product bowl with a level, an infeed and outfeed star-wheel. Each bottle fills progressively as it travels round, with a thin product stream while it is under a valve. When it stops, the carousel halts, streams cut and bottles stay part-filled.
- **M5 Capper:** a cap hopper and chute, a rotary capper whose heads descend onto passing bottles and a cap appears on each. Starved: heads idle. Air loss: slower, jerky strokes.
- **M6 Labeller:** bottles spin against a label roll and an ivory label with a blue band wraps on.
- **M7 Case packer:** groups of six bottles (2 x 3) are lifted by a gantry arm into a carton, cartons slide onto a pallet and the stack grows.
- **M8 Conveyor drive:** motor and gearbox, belt moving at the drive's throughput.
- **M9 Air compressor:** tank, gauge with an animated needle, air lines to the capper and packer with faint travelling pulses. A leak shows as small puffs at the leak point.
- **Bottle flow and queues:** on each bottle conveyor segment, the number of queued bottles is set from the edge `fill` (compressed together at the downstream end), with bottles upstream of the queue moving at the belt speed. The pile-up must match the simulator's buffer level to within one bottle. Unit-test this layout function.
- **Failure visuals:** a stopping machine winds down over about a second, never an instant cut. Starved machines show a gap in the bottle stream and an idle marker, blocked machines show the queue backing up to them, and a soft pulse travels along the affected edges. Labels show the run state in words (Starved, Blocked, Tripped, Failed) as well as the alert status.
- **Interaction:** click any machine in the scene to get a small card with "Stop now", "Inject fault" (only faults valid for that type) and "Repair", with a keyboard-accessible equivalent in the side panel.

## Simulation spec (summary; full detail goes in `docs/sim-spec.md`)
- **Plant (simplified beverage bottling plant), nine machines in three zones:** Preparation: M1 Syrup mixer, M2 Transfer pump, M3 Chiller. Line: M4 Rotary filler, M5 Capper, M6 Labeller, M7 Case packer. Conveying and utilities: M8 Conveyor drive, M9 Air compressor. Types: mixer, pump, chiller, filler, capper, labeller, packer, conveyor, compressor.
- **Connections (typed edges, defined once in `src/sim/graph.ts`), 11 in total:** material flow M1 to M2 to M4 to M5 to M6 to M7 (five edges), each with a buffer in sim-minutes and a bottle capacity (the mixer tank, then accumulation conveyors). Utility supply: M3 (chiller) to M4 (product temperature), M9 (compressed air) to M5 and M7. Carrier: M8 (conveyor drive) to M5, M6 and M7.
- **Propagation rules:** (1) Starvation: if an upstream machine stops, the next one keeps running until the inbound buffer empties, then it is starved. (2) Blocking: if a downstream machine stops, the one before it keeps running until the outbound buffer fills, then it is blocked (for the mixer, blocked means the tank is full). (3) Supply loss: chiller loss raises product temperature until the filler goes into a quality hold (tripped) after a delay; air loss slows the capper and packer then stops them; a conveyor drive stop starves the capper, labeller and packer immediately and blocks the filler once its outbound buffer fills. Every machine has a run_state: running, starved, blocked, tripped or failed, a `throughput` from 0 to 1, and each edge has a `fill` from 0 to 1. Buffer sizes, delays and limits are illustrative numbers in config.
- **Channels on every machine:** temperature (C), vibration RMS (mm/s), pressure (bar; use line, loop or air pressure where a machine has no natural pressure), energy (kW), plus load (0 to 1) as the driver.
- **Time:** 1 sim-minute per sample. Live default is 1 sample per real second, speeds 1x / 5x / 30x of that, plus pause.
- **Faults.** Generic: bearing_wear, overheating, pressure_drop, overload, sensor_dropout, and shock (a transient that must NOT raise an alert). Signature faults by type: mixer agitator unbalance and overload; pump cavitation or dry run and filter clog; chiller refrigerant leak (pressure falls, temperature rises) and condenser fan unbalance; filler carousel bearing wear and valve sticking; capper chuck wear and jam; labeller drive bearing wear; packer jam and air leak; conveyor drive bearing wear, gearbox pinion tooth-flank pitting and belt overload; compressor air leak and overheating. Each fault is marked gradual (builds over time, can be predicted) or sudden (abrupt stop, for example filler bearing seizure, capper jam, belt snap). Each type only gets faults that make sense for it. Effects caused by another machine are logged as fault_type `induced` with a cause_machine.
- **Ground truth per sample:** state (healthy | degrading | failed), run_state, fault_type, cause_machine (for induced effects), inbound buffer level, time_to_failure in samples (empty if none).
- **Seeds:** training 1 to 200, test 1001 to 1060, never overlapping.

## ML spec (summary)
- Window 60 samples, stride 5. Features per machine and channel: mean, std, rms, peak, kurtosis, slope, plus temperature-vibration correlation. Features are normalised by each machine type's nominal baseline in config, so one shared model works across the nine machines (if one type is clearly worse, say so and consider per-type thresholds). Document the choice in `docs/sim-spec.md`.
- **Anomaly:** IsolationForest(n_estimators=100, max_samples=256, random_state=42) trained on healthy windows only (a machine that is merely starved or blocked is behaving normally and counts as healthy). Score 0 to 1, higher = more anomalous, `s = 2^(-E[h]/c)` as in Liu, Ting and Zhou (2008). Alert threshold = 99th percentile of healthy validation scores.
- **Risk:** RandomForestClassifier (at most 60 trees, depth at most 8, balanced class weights) estimating P(failure within the next 120 samples).
- **Baseline to beat:** fixed thresholds on vibration and temperature with persistence.
- **Report, gradual faults:** precision, recall, F1; false alarms per sim-day on healthy runs; detection lead time (median and 10th percentile); ROC-AUC and PR-AUC for risk; recall by fault type and by machine type; plant-level lead time (from the first sustained alert on the root-cause machine to the first other machine becoming starved, blocked or tripped); baseline vs model; feature importances.
- **Report, sudden faults:** these cannot be predicted, so report detection delay (how soon the stop is flagged and diagnosed) and root-cause top-1 accuracy over the held-out cascade runs, never a lead time.
- All on held-out seeds, labelled "on simulated held-out runs".
- **Time-to-threshold:** trend fit on a health index, always labelled "illustrative estimate, not remaining useful life".

## Training mode levels
1 Meet the Twin, 2 Clean the Signal, 3 Spot the Anomaly, 4 Predict the Failure, 5 Energy Detective, 6 Trace the Cascade (the What-If Lab), then a final assessment (Shift Manager). Every level: hook, explore in 3D, try it, three-question quiz, recap card, and an "Under the hood" panel with the real method and a reference. Content lives in data files under `src/learn/`. Keep explanations short and accurate. Do not state anything the simulation does not show.

## Quality bar for every task
- `npm run typecheck && npm run build && npm test` pass.
- Run `npm run qa:shots`, then LOOK at the screenshots (1440x900 and 390x844). Fix overlap, clipping, low contrast and ugly 3D before saying done. Do at least two refinement passes on anything visual.
- No console errors or warnings.
- Pure logic gets unit tests. Keep files focused (aim under about 300 lines).
- Commit after each task with a clear message.

## Working style
- For big tasks, give a short plan first, then implement.
- Read the existing code before changing it. Extend what is there, and do not rewrite working infrastructure.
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
