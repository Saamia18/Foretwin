# Foretwin: build prompts

## How to use
1. Make an empty folder (for example `foretwin`), put `CLAUDE.md` in it, open that folder in VS Code and start Claude Code there. You need Node 20+ and Python 3.10+.
2. Paste the prompts in order, one at a time. Wait for it to finish, run the app, look at it, then commit.
3. For Prompts 3, 6, 9 and 10, switch to Plan mode first so it shows a plan before editing anything.
4. Every prompt ends with "Done when". If a check fails, paste the error back instead of moving on.
5. If something looks off, use the Fix-it prompts at the end instead of re-running a build prompt.

The order matters. Prompts 2 to 7 build the real core (simulator, models, metrics). Prompts 9 to 12 are the training mode on top. If time runs short, stop after Prompt 8 and jump to Prompt 11 and Prompt 13: you still have a complete project.

---

## Prompt 0: Scaffold and tooling

```
Read CLAUDE.md fully before doing anything. Set up the project in the current folder (no sub-folder).

1. Vite + React 18 + TypeScript (strict). Runtime deps: three @react-three/fiber@8 @react-three/drei@9 zustand lucide-react @fontsource-variable/fraunces @fontsource-variable/dm-sans @fontsource-variable/jetbrains-mono. Dev deps: tailwindcss@3.4 postcss autoprefixer vitest tsx @types/three @types/node playwright.
2. Tailwind configured so colours, fonts and radii read from CSS variables (the tokens arrive in the next prompt).
3. Create the folder layout from CLAUDE.md, each folder with a short README.md saying what belongs there.
4. package.json scripts: dev, build, typecheck, test (vitest run), gen:data, gen:features, ml, qa:shots. gen:data, gen:features and ml can be stubs that print "not implemented yet".
5. scripts/qa-shots.mjs: builds, serves with `vite preview`, opens each hash route given on the command line (default: #/, #/learn, #/energy, #/lab, #/model, #/about, #/kit) in Playwright Chromium at 1440x900 and 390x844, saves PNGs into qa/, and prints console errors and warnings per route. Run `npx playwright install chromium` once.
6. A tiny hash router (no router library) with those routes, each rendering a placeholder.
7. git init, a .gitignore (node_modules, dist, qa, ml/.venv, ml/data, ml/out, __pycache__, *.csv), first commit.

Done when: `npm run dev` shows a plain cream page (#F5EEDC), `npm run typecheck && npm run build && npm test` pass and `npm run qa:shots` writes images. Do not build features yet.
```

## Prompt 1: Design system and app shell

```
Implement the design system from CLAUDE.md and the app shell.

- Tokens in src/styles/tokens.css, mapped into the Tailwind theme. Import the three fonts from @fontsource packages.
- Top bar: logo mark (an original SVG of two overlapping rounded squares, one solid terracotta and one outlined in ink), the wordmark "Foretwin" in Fraunces, navigation pills (Twin, Learn, Energy, What-If Lab, Model, About), a Demo Mode button, a sound toggle, and the always-visible pill "All data is simulated".
- Layout: at 1100px and wider, two panes (3D left, panels right). Below 1100px stacked. Below 640px a bottom tab bar replaces the pills.
- Reusable components in src/ui/components: Card, StatusBadge (Normal / Watch / Warning / Critical, each with icon + text + colour), Button (primary terracotta, secondary ivory, ghost), Tooltip, Tabs, Slider, Toggle, StatTile, Sparkline, Skeleton, Drawer, Modal.
- A #/kit route that renders every component in every state so it can be reviewed in one screenshot.
- Paper feel: a very subtle noise texture via CSS (inline SVG data URI under 2 KB). No image files.
- Keyboard focus rings visible on everything interactive. Check text contrast is at least 4.5:1 and report any pair that fails.

Done when: the shell and #/kit look polished at both screenshot sizes, you have looked at them and fixed what was off, checks pass, and it is committed.
```

## Prompt 2: Simulator core and dataset generator

```
Build the simulator in src/sim as pure, seeded TypeScript, following the Simulation spec in CLAUDE.md. Write docs/sim-spec.md as you go.

- rng.ts: mulberry32 plus a gaussian helper. No Math.random or Date.now anywhere in src/sim.
- config.ts: every constant in one place (machine nominals, noise levels, limits, fault profiles, sample time, energy tariff for later).
- machine.ts: a pure step function per machine. Keep the relations simple and explainable and comment each one:
  temperature follows a first-order lag towards ambient + k*load + fault heat; vibration grows with load and with fault amplitude; pressure has a nominal with fault drops; energy = base + k*load^2 + fault penalty.
- Faults: bearing_wear (health index falls from 1 to 0 with randomised onset and rate, vibration gain grows exponentially as it falls, temperature and energy rise slowly, the machine fails at 0), overheating, pressure_drop, overload, sensor_dropout (NaN or flatline for N samples), shock (a short vibration spike that must not change the health index).
- factory.ts: the four-machine line with the dependency rule (a failed or stopped machine starves everything downstream), throughput, ground-truth labels (state, fault_type, time_to_failure), and a run(seed, scenario) function.
- baseline-alarm.ts: the plain fixed-threshold alarm with persistence and hysteresis, used later as the baseline to beat.
- clock.ts: speeds 1x / 5x / 30x and pause, driving fixed steps.
- scripts/gen-dataset.ts (run with tsx): `npm run gen:data` writes ml/data/train.csv (seeds 1-200) and ml/data/test.csv (seeds 1001-1060). About 40% of runs are healthy, the rest have one fault type each, spread evenly. Columns: run_id, seed, t, machine, temp, vib, press, energy, load, state, fault_type, ttf. Keep each CSV under about 25 MB, and print a summary table of runs per fault type.
- Vitest tests: same seed gives identical output; values stay in sane bounds; bearing wear is monotonic in health index; a shock does not change the health index; dropout produces NaN or flatline; a failed upstream machine zeroes downstream throughput; the CSV schema matches.

Done when: tests pass, `npm run gen:data` produces both files and prints the summary, docs/sim-spec.md describes every equation and fault, and it is committed.
```

## Prompt 3: The 3D factory diorama (use Plan mode)

```
Build the 3D scene in src/three: a tabletop factory diorama, using only procedural geometry. Follow the 3D look in CLAUDE.md exactly. This is the most visible part of the project, so spend effort on how it looks.

- Base: a thick rounded slab like a diorama base, with a faint grid and a cable tray.
- Four machines along the line, each recognisable and a bit toy-like:
  M1 Air compressor: horizontal capsule tank, small motor, round pressure gauge with a needle.
  M2 Coolant pump: volute casing, motor on top, inlet and outlet pipes.
  M3 Drive motor: cylindrical body with instanced cooling fins, end caps, rotating shaft and coupling.
  M4 Gearbox: rounded casing; an X-ray toggle makes the casing translucent to show two meshing gears and the sensor pucks.
- A conveyor linking them, with small crates moving along it. Each machine has a sensor puck with a status LED and a soft glow ring.
- Idle animation: rotating shafts, belt and crates, a very small ambient bob. Respect prefers-reduced-motion.
- Props: `status` (Normal / Watch / Warning / Critical / Stopped), `heat` (0 to 1), `vibration` (0 to 1) per machine. Heat tints the body from cream through amber to terracotta, vibration adds a small jitter, status sets the LED and ring colour. Stopped machines go still and slightly desaturated.
- Labels with drei Html and thin leader lines, fading with distance, never overlapping.
- Camera: presets Overview and one close-up per machine with a smooth fly (damped, not teleporting); expose `focus(name)`. Add a small top-down minimap (SVG) where clicking a machine flies the camera there.
- Performance: under 150 draw calls, shadows at 1024, pause rendering when the tab is hidden, a dev-only FPS overlay shown with `?fps`.

Take screenshots from three angles (overview, a close-up, and top-down), critique them honestly in a short list (lighting, colour, composition, shadow darkness, readability, z-fighting), fix the worst items and repeat once.

Done when: the scene looks warm, soft and readable at 1440x900 and 390x844, checks pass, and it is committed. Show me the final screenshots.
```

## Prompt 4: Wire the live twin to the simulator

```
Connect the simulator to the scene and build the live Twin page (#/).

- A zustand store holds one simulator instance and publishes snapshots to the UI at 10 Hz. The fixed-step loop lives in a hook. Controls: pause, speed (1x / 5x / 30x), Reset.
- Right-hand panel:
  Machine cards for all four machines, each with StatusBadge and a sparkline; clicking one focuses the camera.
  Selected-machine detail: a radial gauge for vibration with zone arcs (sage / mustard / terracotta), plus temperature, pressure and energy tiles with live tabular numbers, and 60-sample canvas strip charts with threshold lines.
  Line summary: throughput bar and a count of machines running.
- The 3D scene reacts to the live data (heat, jitter, LED status).
- Scenario buttons: Normal baseline, Progressive bearing wear, Transient shock, Overheating, Overload, Pressure drop. Each applies the fault to the selected machine.
- Event log in a calm monospaced style on a cream inset: timestamps in sim time, one line per state change or fault injection.
- Data-link toggle: when cut, the twin keeps drawing but values grey out and a "stale for 00:12" badge counts up. This is needed for Level 1.
- Keep React re-renders cheap: no setState per frame; canvas charts draw from a ring buffer.

Done when: I can inject each fault and watch the 3D scene, gauges and charts respond, with no console warnings, checks pass, screenshots reviewed at both sizes, and it is committed.
```

## Prompt 5: Sound

```
Build the sound engine in src/audio using only the Web Audio API (no audio files). Unlock on the first user gesture. The sound should be warm, soft and wooden, never sci-fi.

- Master gain with a volume slider and mute, persisted in localStorage inside try/catch. A separate Alarms mute.
- Ambient room tone (very quiet, filtered noise).
- A hum per machine: pitch follows its speed, volume and stereo pan follow its position in the scene, louder for the focused machine. The hum gets rougher with vibration.
- UI sounds: soft wood-block click, quieter hover tick, two-note success chime, low gentle thud for a wrong answer, a short rising arpeggio for a level complete.
- Alarms: Watch is silent, Warning is a soft two-tone every 6 seconds, Critical is the same but faster. A short relay-click noise burst when a machine stops. On phones, a short vibration for Critical (guarded by feature detection).
- Clamp gains so nothing clips, fade out when the tab is hidden, and show a small "Tap to enable sound" hint until the first gesture.
- Put the pure parts (pitch mapping, gain curves, pan) in a separate module with unit tests.
- Hook it up: the sound toggle in the top bar, the machine hum, the alarms from state changes, and UI sounds on Buttons and Tabs.

Done when: sounds play after the first click, mute and alarm-mute work, tests and checks pass, and it is committed. Tell me clearly that you cannot hear it, so I know to check the sound myself.
```

## Prompt 6: ML training and export, Python side (use Plan mode)

```
Build the ML pipeline, following the ML spec in CLAUDE.md. Python only trains and evaluates. All feature maths lives in TypeScript.

1. src/ml/features.ts: windowed features (window 60, stride 5) exactly as in the spec, plus an exported FEATURE_NAMES list. scripts/gen-features.ts reads the raw CSVs, computes features with this same code, and writes ml/data/features_train.csv and features_test.csv with labels (window state, whether failure occurs within the next 120 samples, time to failure, machine, run_id, seed). `npm run gen:features`. Add a test for the feature functions with hand-computed values.
2. ml/requirements.txt and a venv set-up note in ml/README.md.
3. ml/train_anomaly.py: IsolationForest on healthy windows only, using a validation split of healthy runs to set the alert threshold at the 99th percentile of healthy scores.
4. ml/train_risk.py: RandomForestClassifier (at most 60 trees, depth at most 8, balanced class weights) for failure within 120 samples.
5. ml/evaluate.py on the held-out test seeds, writing ml/out/metrics.json with: precision, recall and F1 for the anomaly flag against degrading and failed windows; false alarms per sim-day on healthy runs; detection lead time (median and 10th percentile, in sim-minutes) from the first sustained alert to failure; ROC-AUC and PR-AUC for the risk model; confusion matrix; the same numbers for the fixed-threshold baseline from src/sim/baseline-alarm.ts (compute the baseline in a TS script and read its output, do not re-implement it in Python); feature importances. Also save a few matplotlib figures in cream-themed styling.
6. ml/export_models.py: write public/models/anomaly.json (all trees as arrays of feature, threshold, left, right and n_node_samples, plus max_samples, threshold and the normaliser), public/models/risk.json (trees with leaf class probabilities), public/models/features.json, public/models/metrics.json, and ml/out/parity.json (200 feature rows with the exact scikit-learn outputs).
7. `npm run ml` runs the whole chain in order and stops on the first error.

Report the real numbers you get, honestly, including if the models do not beat the baseline. If they do not, say so and propose a fix before touching anything. Do not tune against the test seeds.

Done when: `npm run ml` runs end to end on my machine, the JSON files exist, and it is committed.
```

## Prompt 7: Browser inference, parity test and Model Report

```
Port inference to the browser and prove it matches scikit-learn.

- src/ml/anomaly.ts: evaluate the exported Isolation Forest in TypeScript. Read scikit-learn's IsolationForest source for the exact path-length rule (the leaf adds the average path length of n_node_samples) and the normaliser using max_samples. Output a 0 to 1 score, higher = more anomalous.
- src/ml/risk.ts: average the leaf probabilities across trees.
- A vitest parity test that loads ml/out/parity.json and asserts the maximum absolute difference is below 1e-6 for both models. If it fails, fix the TypeScript, not the tolerance.
- #/model (Model Report page): read public/models/metrics.json and show a baseline-vs-model comparison, confusion matrix, lead-time distribution, feature importances, and a short plain-language "How these were measured" note ("held-out simulated runs, not a claim about real machines"). If metrics.json is missing, show an empty state with the exact command to run. Never show a number that is not in the file.

Done when: the parity test passes, the page renders from the real file, checks pass, screenshots reviewed, and it is committed.
```

## Prompt 8: Live alerts, explanations and recommendations

```
Bring the models into the live twin.

- src/ml/monitor.ts: every second, compute features for the latest window per machine, run the anomaly and risk models, and publish the scores.
- Alert state machine per machine: Normal, Watch, Warning, Critical, with persistence and hysteresis so a shock does not raise an alert and a flicker does not toggle it. Unit-test it against the simulator: a shock stays Normal; progressive bearing wear goes Watch, Warning, Critical in order.
- Explanations: show the top three contributing signals for the current score (largest deviation from the machine's healthy baseline), in plain words.
- Recommendations: rule-based table in src/content/recommendations.ts that maps the dominant signal pattern plus alert state to a suggested action (for example "vibration and temperature rising together: inspect the bearing"). Advisory wording only.
- Risk %, and an illustrative time-to-threshold estimate from a trend fit, labelled "illustrative estimate, not remaining useful life".
- A "Plain alarm vs Foretwin" timeline strip that shows when each one first alerted and the lead time gained, for the current scenario.
- Alerts appear as calm toasts and event-log lines, and trigger the alarm sounds.

Done when: running Progressive bearing wear shows Foretwin alerting before the plain alarm in the strip (if the real numbers say otherwise, show that honestly), shock is rejected, tests pass, screenshots reviewed, and it is committed.
```

## Prompt 9: Training mode framework and Levels 1 to 4 (use Plan mode)

```
Build the training mode at #/learn on top of the existing engine. Keep it calm and tidy, not childish.

- Trail map home: an SVG path with level nodes (locked, available, done) and a progress summary.
- Level page: the 3D scene or a level-specific visual on the left, a guide card on the right with steps. Steps are data-driven (src/learn/levels/*.ts) with types: read, explore (continues when a condition is met, for example "select the pump"), task, quiz. Each level ends with a recap card and has an "Under the hood" drawer showing the real method and a short reference from CLAUDE.md.
- A small original robot guide in SVG with four moods (neutral, happy, thinking, concerned) that reacts to answers. A hover glossary (about 25 terms in src/content/glossary.ts). Progress stored in localStorage inside try/catch.
- Level 1, Meet the Twin: explore the four machines, then use the data-link slider to cut and restore the feed and see a stale twin.
- Level 2, Clean the Signal: a noisy stream with gaps and spikes; the learner drags fix cards (fill gaps, remove spikes, smooth, normalise) onto the timeline with a live preview and a score based on error reduction against the ground truth.
- Level 3, Spot the Anomaly: a 3D point cloud of windows in three features. Show how an Isolation Forest isolates one point with random cuts and a path-length counter. Then a 30-second "beat the model" round where the learner flags anomalies in a stream and is scored on precision and recall against the ground truth next to the model's own result.
- Level 4, Predict the Failure: a trend chart with the threshold; the learner chooses a maintenance time with a slider; a simple cost model (illustrative cost units, clearly labelled) compares planned stop against unplanned downtime; reveal the outcome and the model's risk curve.
- Three accurate multiple-choice questions per level with one- or two-sentence explanations. Do not state anything the simulation does not show.
- UI copy: "levels", "assessment", "training mode". Light scoring only.

Done when: all four levels can be completed, progress persists, the robot reacts, tests for step logic and scoring pass, screenshots reviewed at both sizes, and it is committed.
```

## Prompt 10: Energy view, What-If Lab, Levels 5 and 6 (use Plan mode)

```
Add the Energy view (#/energy), the What-If Lab (#/lab) and Levels 5 and 6.

Energy view
- Per-machine energy over time against its own baseline, with idle-running (low load but high energy) and overload flags using a z-score against the baseline.
- Waste estimate in kWh and in rupees using the illustrative tariff in config, labelled "illustrative tariff".
- A scheduling what-if: shifting machine start times shows the change in peak demand.

What-If Lab
- Inject any fault on any machine with a severity slider.
- Show the cascade: starved downstream machines go idle in the scene, and a throughput bar drops.
- Compare three actions (carry on, reduce load, stop for maintenance) by running copies of the simulator forward from the current state with the same seed for the next N hours, and show lost output, energy used and failure risk side by side. Use real simulator runs, not hard-coded outcomes.

Level 5, Energy Detective: find the two wasteful machines among four by inspecting the charts, apply an action, and see the kWh saved.
Level 6, What-If Lab: a guided scenario using the lab, scored as an assessment on the decision quality.

Unit-test the cascade, the idle and overload detectors and the forward-run comparison. Reuse the framework from Prompt 9.

Done when: both pages and both levels work, numbers come from the simulator, tests pass, screenshots reviewed, and it is committed.
```

## Prompt 11: Tours (coach tour and Demo Mode)

```
Build two guided experiences.

Coach tour (first visit)
- A spotlight overlay with tooltip steps that target elements marked with `data-tour` ids. Next, back, skip, keyboard support, progress dots, replay from the top bar. Remember completion in localStorage inside try/catch.

Demo Mode (a hands-free 60-second tour for the viva)
- Button in the top bar. A pure, data-defined timeline (like a list of {at, run} steps) drives camera moves, scenario presets, panel scrolling and highlights. A caption bar with a progress line shows what is happening. A visible cursor glides to targets and "clicks" them. Stop at any time returns the twin to a clean baseline.
- Story: baseline, progressive bearing wear (Watch, Warning), the shock being correctly ignored, then the plain alarm vs Foretwin strip and a closing summary card with the real numbers from metrics.json.
- Sound follows the user's mute settings.
- A test that runs the timeline against the real headless simulator and checks the expected state transitions happen in order.

Done when: Demo Mode runs start to finish by itself, Stop works, the test passes, checks pass, and it is committed. Record a short note of anything you could not verify.
```

## Prompt 12: Final assessment and progress (keep it light)

```
Add the final assessment and a light progress layer.

- Shift Manager assessment: a three-minute seeded shift with random faults. The learner can inspect, reduce load, schedule maintenance or stop a machine. Score uptime, energy used, response time and unnecessary stops. A result screen with a grade and a review of what the models flagged and when. Uses the same simulator.
- Ranks by completed levels and assessments: Apprentice, Technician, Engineer, Plant Manager. Eight small tasteful badges. A streak counter. All in localStorage inside try/catch.
- Tone: calm and professional. No confetti, no "boss", no "XP".
- Unit-test the scoring.

Done when: the assessment can be completed and scored, ranks and badges update, tests pass, screenshots reviewed, and it is committed.
```

## Prompt 13: Polish, About page, export and deploy

```
Finish the project.

- About page: objectives, the methodology stages, the assumptions and limitations below, team and guide names read from a config file (leave placeholders), and the full reference list from CLAUDE.md with DOI links.
  Limitations text: all data is simulated and no hardware is used in this phase; results demonstrate the pipeline on simulated data and do not claim real-world accuracy; fault models are simplified and not validated against a specific real machine; failure prediction depends on how realistic the simulated degradation is; the system is advisory only; real sensor integration is future work and the data interface is designed to accept it; AR is optional and out of scope.
- Telemetry export (CSV and JSON) with a column or field marking every row as simulated.
- Responsive pass at 390px and an accessibility pass (focus order, aria-labels, reduced motion, captions in tours, colour never the only signal).
- Performance pass: measure FPS and fix anything under 50 on a laptop.
- Favicon (SVG), page title, description and theme-color `#F5EEDC`, a friendly 404 route.
- README: what it is, how to run, how the ML pipeline works (`npm run ml`), how to deploy to Vercel (static Vite build, no env vars).
- Run `npm run qa:shots` for every route at both sizes, review them all, fix what is wrong, then run typecheck, build and test one last time.

Done when: everything passes and a final summary lists anything not verified (real phone, real speakers, other browsers).
```

## Prompt 14 (optional): External dataset check

```
Before writing any code, ask me which public dataset I have downloaded into ml/external/ (for example a bearing run-to-failure set or a predictive-maintenance benchmark) and what its license says. Do not download anything yourself.

Then add an optional script that computes the same style of windowed features from that dataset's single vibration channel, evaluates the Isolation Forest idea on it, and writes a separate "External check" block to metrics.json, labelled with the dataset name and license and clearly separate from the simulated results. Show it as its own section on the Model Report page. If the dataset does not fit our features, say so and propose the smallest honest adaptation.
```

---

## Fix-it prompts

**Visual polish pass**
```
Run npm run qa:shots for every route at both sizes and look at every image. List the 10 worst visual flaws, ranked (alignment, spacing against the 4-point scale, text overflow, contrast, shadow weight, label overlap, empty and loading states, 3D readability). Fix the top 8, re-run the screenshots, and show me before and after for the three biggest changes.
```

**The 3D feels flat or ugly**
```
Critique the 3D scene against the 3D look in CLAUDE.md. Adjust only lighting, materials, colours, shadow softness, fog, camera angle and composition (not the geometry) until it reads as a warm, soft, tactile diorama. Try three variations, screenshot each, pick the best and explain why.
```

**Performance**
```
Measure FPS with ?fps in the overview and in a close-up on this machine. If under 55, find the top three causes (draw calls, shadow cost, per-frame React updates, canvas redraws) with evidence, fix them, and show before and after numbers.
```

**Bug triage**
```
Run typecheck, build, tests and qa:shots. List every console error, warning, failing test and visual glitch. Fix root causes, not symptoms. Report what is still broken.
```

**Viva notes**
```
Write docs/VIVA.md: a two-minute explanation of the project, a mermaid architecture diagram (simulator, features, Python training, exported models, browser inference, twin, training mode), the honest answer to "why simulated data", "why a training mode", "how do you know the model works" (using the real numbers in metrics.json), and a list of 15 likely questions with short, honest answers. Do not invent any number.
```
