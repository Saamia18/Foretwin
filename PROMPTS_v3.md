# Foretwin: build prompts v3 (bottling plant, 9 machines)

You have already run Prompts 0, 1, 2 and the old Prompt 3 (a 4-machine scene). This file migrates what you built to the bottling plant and then continues. Ignore PROMPTS.md and PROMPTS_v2.md.

## Before you start
1. Replace `CLAUDE.md` in your project folder with the new one. Start a fresh Claude Code chat (or begin with: "CLAUDE.md was updated. Re-read it fully first.").
2. Run the prompts in this order, one at a time: **A, B, C, then 4, 5, 6 ... 14.** Commit after each. If a check fails, paste the error back instead of moving on.
3. Use Plan mode for B, C, 6, 9 and 10.
4. What stays: your design system, app shell, scene infrastructure (camera rig, labels, minimap, lights, fly, FPS overlay) and the simulator core. What changes: the machines, the plant graph and the process visuals.

If time runs short: A, B, C, 4, 6, 7, 8, then 11, 13 and 14 still give you a complete, defensible project. Prompts 5, 9, 10 (except the What-If Lab) and 12 are the first to cut. If Prompt C is too much, keep the mixer, chiller, filler, capper and the bottle queue and cut the labeller and packer visuals.

---

## Prompt A: Refactor the simulator into the bottling plant

```
Read CLAUDE.md again, especially the Simulation spec and the Process visuals section. The simulator in src/sim currently models a 4-machine line. Refactor it into the 9-machine bottling plant. Keep everything pure, seeded and tested. Read the existing code first and extend it. Keep existing APIs working where they still make sense, and update tests and callers, including src/three, which still uses the old ids: keep it compiling, because the scene is rebuilt in the next prompt.

- config.ts: replace the roster with M1 to M9 (id, name, zone, type, nominal value, noise and limit per channel). Types: mixer, pump, chiller, filler, capper, labeller, packer, conveyor, compressor. Each type lists the faults valid for it and whether each fault is gradual or sudden. Put every buffer size (in sim-minutes and as a bottle capacity), delay and trip limit here as an illustrative number.
- graph.ts: typed edges: material (with buffer size), utility (chiller to filler for product temperature; compressor to capper and packer for air pressure) and carrier (conveyor drive to capper, labeller and packer). Validate that every id exists and that material edges have no cycle. 11 edges in total.
- factory.ts: implement the propagation rules from CLAUDE.md: starvation after the inbound buffer empties, blocking after the outbound buffer fills (for the mixer, blocked means tank full), chiller loss raising product temperature until the filler goes into a quality hold (tripped) after a delay, air loss slowing then stopping the capper and packer, and a conveyor stop starving the capper, labeller and packer immediately and blocking the filler once its outbound buffer fills. Each machine exposes run_state (running, starved, blocked, tripped, failed) and `throughput` (0 to 1). Each edge exposes `fill` (0 to 1). The 3D scene will be driven only by these.
- Faults: keep the generic ones and add the per-type signature faults from CLAUDE.md. A machine only receives faults valid for its type. Effects caused by another machine are labelled fault_type "induced" with a cause_machine.
- Rows (in memory and in the CSV): keep existing columns and add run_state, throughput, buffer_in_pct, cause_machine.
- Named scenarios: healthy; filler-stop (sudden); capper-jam (sudden); chiller-failure (gradual); conveyor-drive-pitting (gradual); compressor-air-loss (gradual).
- scripts/gen-dataset.ts: a mix of healthy runs, single-machine faults across every type, and cascade runs, with the same disjoint train and test seeds. Print a summary table of runs per machine type and per fault type. Keep each CSV under about 25 MB (use fewer hours or runs if needed).
- Tests: graph validity; starvation starts exactly when the buffer empties; blocking works upstream; filler-stop starves the capper after its buffer empties and backs up to the mixer; capper-jam blocks the filler once the buffer fills; chiller loss eventually trips the filler; conveyor stop behaves as specified; determinism by seed; CSV schema; each machine type only receives valid faults; throughput and fill always stay within 0 to 1.
- Update docs/sim-spec.md with the roster, graph, propagation rules and every equation.

Done when: tests pass, `npm run gen:data` runs and prints the new summary, docs are updated, the app still builds, and it is committed.
```

## Prompt B: Rebuild the scene for the bottling plant (use Plan mode)

```
Read the existing src/three first (scene, lights, camera rig, labels, minimap, controls, FPS overlay, fly, label layout, palette, geometry helpers). Keep the working infrastructure and extend it. Replace the four old machines, the old layout and the old conveyor with the bottling plant. Machine roster, zones and connections come from src/sim/config.ts and graph.ts. Do not hard-code them in the scene.

Build in stages. After each stage take screenshots, critique them honestly and fix the worst problems before moving on.
Stage 1: new layout and slab; the filler only, as a recognisable static shell.
Stage 2: the other eight machines as static shells, built from shared parametric builders with merged geometry per material.
Stage 3: connections (conveyors, product pipes, chilled-water pipes, air lines), the mixer tank, labels, minimap, camera presets.
Stage 4: polish and performance.

Scene
- Slab roughly 22 x 10. Product flows left to right along the front: mixer, transfer pump, filler, capper, labeller, case packer, with a bottle conveyor running from the filler to the packer and its drive near the middle. The chiller and its heat exchanger sit on the back row between the pump and the filler. The air compressor sits on the back row near the capper and packer.
- Static shells (recognisable and a bit toy-like, 8 draw calls or fewer each; the process animation comes in the next prompt):
  M1 Syrup mixer: cylindrical tank with a viewing window, paddle agitator motor on top, inlet pipes.
  M2 Transfer pump: pump body and motor on a skid, suction and discharge pipes.
  M3 Chiller: compressor, condenser with a fan grille, a small plate heat exchanger near the product pipe, chilled-water loop pipes.
  M4 Rotary filler: round carousel with 16 filling stations, central product bowl, infeed and outfeed star-wheels.
  M5 Capper: rotary capper with heads and a cap hopper with a chute.
  M6 Labeller: rotary table with a label roll.
  M7 Case packer: gantry arm over a carton bed and a pallet.
  M8 Conveyor drive: motor and gearbox at the conveyor.
  M9 Air compressor: horizontal tank on saddles, motor, gauge.
- Connections from the graph: bottle conveyors for the line, product pipes (teal), chilled-water pipes (pale blue), air lines (sage). Process colours are in CLAUDE.md and are never used for status.
- Every machine has a sensor puck with a status LED (pulsing for warning and critical) and a glow ring.
- Props (updated): a `machines` record keyed by id with status (normal, watch, warning, critical, stopped), run_state, throughput, heat and vibration; an `edges` record keyed by edge id with fill. Read them in useFrame from a ref. Never rebuild geometry or re-render React per frame. In reduced-motion mode (frameloop demand) call invalidate() whenever the data changes, and restore the right frameloop when the tab is visible again.
- Labels: compact by default (short name plus status badge); show run state in words when not running; deterministic no-overlap layout (keep the existing tested layout function).
- Camera: keep OrbitControls, the damped fly and focus(name). Presets: overview, top, three zones (Preparation, Line, Utilities) and one close-up per machine. Update the minimap to nine machine buttons.
- Performance: under 180 draw calls including the shadow pass, measured with ?fps. Reuse geometry and instancing aggressively.
- URL hash params for QA: #/?view=<machine id | top | overview | prep | line | utilities>, &demo=states (a mix of statuses).
- Unit-test the pure parts you add (layout from config, builders).

Done when: all nine machines read clearly at 1440x900 and 390x844, draw calls are under 180, checks pass, and it is committed. Save screenshots in qa/ and list the exact paths. Tell me what you could not verify.
```

## Prompt C: Process visuals and the failure cascade (use Plan mode)

```
This is the signature feature. Make the plant visibly alive, driven only by simulator state (run_state, throughput, edge fill), as described in the Process visuals section of CLAUDE.md. It must be attractive: soft, tactile, readable, never noisy.

Build in stages with a screenshot check after each:
Stage 1: bottle flow and queues. A bottle conveyor system with instanced bottles. A pure layout function takes (segment length, queued count from edge fill, belt speed, time) and returns bottle positions: bottles upstream of the queue move at belt speed, queued bottles compress at the downstream end. The visible pile-up must match the simulator's buffer level to within one bottle. Unit-test this function.
Stage 2: the filler. Carousel with 16 stations turning at the machine's throughput, product bowl with a level, star-wheels feeding bottles in and out, each bottle filling progressively as it rides round (instanced liquid inside each bottle), a thin product stream under each active valve. Stopping winds down over about a second; part-filled bottles stay part-filled.
Stage 3: preparation. Mixer: liquid level from the tank buffer, rotating paddle, swirl streaks, inflow streams, tank-full state. Pump: product beads flowing through the pipe and heat exchanger to the filler bowl (instanced beads or Points), cavitation as irregular beads plus bubbles. Chiller: spinning condenser fan, pale blue loop beads, frost tint on the exchanger; when it fails the loop slows, the frost fades and product beads after the exchanger warm from teal towards peach.
Stage 4: finishing. Capper: caps sliding down the chute, heads descending onto passing bottles, a cap appears on each bottle; air loss makes the strokes slower and jerky. Labeller: bottles spin, an ivory label with a blue band wraps on. Packer: groups of six bottles lifted into a carton by the gantry, cartons slide onto the pallet and the stack grows. Compressor: gauge needle, air-line pulses, leak puffs. Conveyor drive: belt speed follows throughput.
Stage 5: failure visuals. Starved machines show a gap in the bottle stream and a small idle marker; blocked machines show the queue backing up to them; a soft pulse travels along the affected edges; labels say Starved, Blocked, Tripped or Failed in words. Add a stretch "follow the bottle" camera that glides along the line from mixer to pallet.
Stage 6: QA scenarios. Support #/?demo=<scenario> for filler-stop, capper-jam, chiller-failure, conveyor-drive-pitting and compressor-air-loss, running the real simulator. For filler-stop and capper-jam take a screenshot sequence at 0 s, 2 s, 10 s and 30 s and check that the queue forms where it should: after filler-stop, the capper starves (gap) and the mixer tank fills; after capper-jam, bottles pile up behind the capper and the filler is blocked.

Constraints: all repeated things are instanced; under 180 draw calls including shadows (measured with ?fps in the busiest view); respect prefers-reduced-motion (slow loops stop, state changes still show); no per-frame React state. Honest critique after each stage (look, readability, clutter, z-fighting, performance). If the draw budget is exceeded, simplify the labeller and packer first.

Done when: running filler-stop shows the capper starving and the line backing up in the 3D scene, running capper-jam shows the queue and the blocked filler, checks pass, and it is committed. Save the screenshot sequences in qa/ and list the exact paths. Tell me what you could not verify (real GPU frame rate, a real phone).
```

## Prompt 4: Wire the live twin to the simulator

```
Connect the simulator to the scene and build the live Twin page (#/).

- A zustand store holds one simulator instance and publishes snapshots to the UI at 10 Hz. The fixed-step loop lives in a hook. Controls: pause, speed (1x / 5x / 30x), Reset. Default speed 1x so a cascade unfolds over seconds.
- Right-hand panel:
  Machine list grouped by zone (Preparation, Line, Conveying and utilities): compact cards with a StatusBadge, run state and a sparkline. Clicking one focuses the camera.
  Selected-machine detail: a radial gauge for vibration with zone arcs (sage, mustard, terracotta), tiles for temperature, pressure and energy with live tabular numbers, and 60-sample canvas strip charts with threshold lines.
  Plant summary: output against nominal (bottles per minute and cartons), machines running out of nine, and the buffer fills as small bars.
- Break-this-machine interaction: clicking a machine in the 3D scene opens a small card with "Stop now", "Inject fault" (only faults valid for that machine type, with a severity slider) and "Repair". The same actions exist in the side panel for keyboard users.
- Scenario buttons: Normal baseline, filler-stop, capper-jam, chiller-failure, conveyor-drive-pitting, compressor-air-loss.
- Event log in a calm monospaced style on a cream inset: timestamps in sim time, one line per state change, fault injection or cascade step, for example "M5 Capper starved: filler stopped".
- Data-link toggle: when cut, values grey out and a "stale for 00:12" badge counts up. This is needed for Level 1.
- Keep React re-renders cheap: no setState per frame, and canvas charts draw from a ring buffer.

Done when: I can break any machine and watch the plant respond in the 3D scene, the charts and the event log, with no console warnings, checks pass, screenshots reviewed at both sizes, and it is committed.
```

## Prompt 5: Sound

```
Build the sound engine in src/audio using only the Web Audio API (no audio files). Unlock on the first user gesture. The sound should be warm, soft and wooden, never sci-fi.

- Master gain with a volume slider and mute, persisted in localStorage inside try/catch. A separate Alarms mute.
- Ambient plant tone (very quiet, filtered noise).
- Machine hums: pitch follows throughput and the hum gets rougher with vibration. Only the focused machine and the three nearest to the camera play at once, with cross-fades, and volume and stereo pan follow their position in the scene.
- Process sounds, rate-limited and very soft: gentle glass clinks from the filler and capper scaled by throughput, a small pneumatic puff from the capper, a quiet conveyor rumble. They fall silent when the machines stop, which makes a stoppage audible.
- UI sounds: soft wood-block click, quieter hover tick, two-note success chime, a low gentle thud for a wrong answer, a short rising arpeggio for a level complete.
- Alarms: Watch is silent, Warning is a soft two-tone every 6 seconds, Critical is the same but faster. A short relay-click burst when a machine trips or stops. On phones, a short vibration for Critical (feature-detected).
- Clamp gains so nothing clips, fade out when the tab is hidden, and show a small "Tap to enable sound" hint until the first gesture.
- Put the pure parts (pitch mapping, gain curves, pan, nearest-machine choice, rate limiting) in a separate module with unit tests.
- Hook it up: the top-bar toggle, machine hums, process sounds, alarms from state changes, and UI sounds on Buttons and Tabs.

Done when: sounds play after the first click, mute and alarm-mute work, tests and checks pass, and it is committed. Tell me clearly that you cannot hear it, so I know to check the sound myself.
```

## Prompt 6: ML training and export, Python side (use Plan mode)

```
Build the ML pipeline, following the ML spec in CLAUDE.md. Python only trains and evaluates. All feature maths lives in TypeScript.

1. src/ml/features.ts: windowed features (window 60, stride 5) exactly as in the spec, plus an exported FEATURE_NAMES list. Features are normalised by each machine type's nominal baseline from config. scripts/gen-features.ts reads the raw CSVs, computes features with this same code, and writes ml/data/features_train.csv and features_test.csv with labels (window state, failure within the next 120 samples, time to failure, machine, machine type, fault type, gradual or sudden, cause_machine, run_state, run_id, seed). `npm run gen:features`. Add a test with hand-computed values.
2. ml/requirements.txt and a venv note in ml/README.md.
3. ml/train_anomaly.py: IsolationForest on healthy windows only (windows where a machine is merely starved or blocked count as healthy), with a validation split of healthy runs to set the alert threshold at the 99th percentile of healthy scores.
4. ml/train_risk.py: RandomForestClassifier (at most 60 trees, depth at most 8, balanced class weights) for failure within 120 samples, trained on gradual faults.
5. ml/evaluate.py on the held-out test seeds, writing ml/out/metrics.json following the "Report, gradual faults" and "Report, sudden faults" lists in CLAUDE.md: for gradual faults precision, recall, F1, false alarms per sim-day, detection lead time (median and 10th percentile, in sim-minutes), ROC-AUC and PR-AUC, recall by fault type and machine type, plant-level lead time on the cascade runs; for sudden faults detection delay (never a lead time); confusion matrix; the same numbers for the fixed-threshold baseline from src/sim/baseline-alarm.ts (compute the baseline in a TS script and read its output, do not re-implement it in Python); feature importances. Save a few matplotlib figures in cream-themed styling.
6. ml/export_models.py: write public/models/anomaly.json (all trees as arrays of feature, threshold, left, right and n_node_samples, plus max_samples, threshold and the normaliser), public/models/risk.json (trees with leaf class probabilities), public/models/features.json, public/models/metrics.json (merging in ml/out/rootcause.json if it exists), and ml/out/parity.json (200 feature rows with the exact scikit-learn outputs).
7. `npm run ml` runs the whole chain in order and stops on the first error.

Report the real numbers you get, honestly, including if the models do not beat the baseline or are weak on some machine type. If so, say so and propose a fix before touching anything. Do not tune against the test seeds.

Done when: `npm run ml` runs end to end on my machine, the JSON files exist, and it is committed.
```

## Prompt 7: Browser inference, parity test and Model Report

```
Port inference to the browser and prove it matches scikit-learn.

- src/ml/anomaly.ts: evaluate the exported Isolation Forest in TypeScript. Read scikit-learn's IsolationForest source for the exact path-length rule (the leaf adds the average path length of n_node_samples) and the normaliser using max_samples. Output a 0 to 1 score, higher = more anomalous.
- src/ml/risk.ts: average the leaf probabilities across trees.
- A vitest parity test that loads ml/out/parity.json and asserts the maximum absolute difference is below 1e-6 for both models. If it fails, fix the TypeScript, not the tolerance.
- #/model (Model Report page): read public/models/metrics.json and show a baseline-vs-model comparison, confusion matrix, recall by fault type and machine type, lead-time distribution including the plant-level lead time, the sudden-fault detection delay and root-cause accuracy when present, feature importances, and a short plain-language "How these were measured" note ("held-out simulated runs, not a claim about real machines"). If metrics.json is missing, show an empty state with the exact command to run. Never show a number that is not in the file.

Done when: the parity test passes, the page renders from the real file, checks pass, screenshots reviewed, and it is committed.
```

## Prompt 8: Live alerts, explanations, root cause and recommendations

```
Bring the models into the live twin.

- src/ml/monitor.ts: every second, compute features for the latest window per machine, run the anomaly and risk models, and publish the scores.
- Alert state machine per machine: Normal, Watch, Warning, Critical, with persistence and hysteresis so a shock does not raise an alert and a flicker does not toggle it. A machine that is only starved or blocked is not an alert. Unit-test it against the simulator: a shock stays Normal; progressive bearing wear goes Watch, Warning, Critical in order.
- Explanations: show the top three contributing signals for the current score (largest deviation from the machine's healthy baseline), in plain words.
- Likely root cause (src/ml/rootcause.ts): when several machines alert or stop, rank the likely root cause using the plant graph, run states and alert times (an earlier alerting machine upstream or on a utility or carrier edge ranks higher; machines that are only starved or blocked rank low). Show a "Likely root cause" card with the chain of effects, for example "Filler stopped, then capper, labeller and packer starved, while the mixer tank filled". Unit-test it on the named scenarios.
- scripts/eval-rootcause.ts: run the root-cause module over the held-out cascade runs and write top-1 accuracy and detection delay to ml/out/rootcause.json. Extend `npm run ml` so this runs before the export step, so metrics.json (still the only source for the UI) includes it.
- Recommendations: a rule-based table in src/content/recommendations.ts that maps the dominant signal pattern plus alert state to a suggested action (for example "vibration and temperature rising together: inspect the bearing"), including rules for each signature fault and each cascade. Advisory wording only.
- Risk %, and an illustrative time-to-threshold estimate from a trend fit, labelled "illustrative estimate, not remaining useful life". Show it only for gradual faults.
- A "Plain alarm vs Foretwin" timeline strip showing when each first alerted and the lead time gained, for the current gradual scenario. For sudden scenarios show detection delay instead and say plainly that sudden stops cannot be predicted.
- Alerts appear as calm toasts and event-log lines, and trigger the alarm sounds.

Done when: running chiller-failure shows Foretwin alerting before the plain alarm (if the real numbers say otherwise, show that honestly), running filler-stop makes the root-cause card name the filler, shock is rejected, tests pass, screenshots reviewed, and it is committed.
```

## Prompt 9: Training mode framework and Levels 1 to 4 (use Plan mode)

```
Build the training mode at #/learn on top of the existing engine. Keep it calm and tidy, not childish.

- Trail map home: an SVG path with level nodes (locked, available, done) and a progress summary.
- Level page: the 3D scene or a level-specific visual on the left, a guide card on the right with steps. Steps are data-driven (src/learn/levels/*.ts) with types: read, explore (continues when a condition is met, for example "select the filler"), task, quiz. Each level ends with a recap card and has an "Under the hood" drawer showing the real method and a short reference from CLAUDE.md.
- A small original robot guide in SVG with four moods (neutral, happy, thinking, concerned) that reacts to answers. A hover glossary (about 25 terms in src/content/glossary.ts). Progress stored in localStorage inside try/catch.
- Level 1, Meet the Twin: follow the product from mixer to pallet by selecting each stage in order, then use the data-link slider to cut and restore the feed and see a stale twin.
- Level 2, Clean the Signal: a noisy stream with gaps and spikes; the learner drags fix cards (fill gaps, remove spikes, smooth, normalise) onto the timeline with a live preview and a score based on error reduction against the ground truth.
- Level 3, Spot the Anomaly: a 3D point cloud of windows in three features. Show how an Isolation Forest isolates one point with random cuts and a path-length counter. Then a 30-second "beat the model" round where the learner flags anomalies in a stream and is scored on precision and recall against the ground truth next to the model's own result.
- Level 4, Predict the Failure: a trend chart with the threshold (use the chiller or conveyor drive); the learner chooses a maintenance time with a slider; a simple cost model (illustrative cost units, clearly labelled) compares a planned stop against unplanned downtime; reveal the outcome and the model's risk curve.
- Three accurate multiple-choice questions per level with one- or two-sentence explanations. Do not state anything the simulation does not show.
- UI copy: "levels", "assessment", "training mode". Light scoring only.

Done when: all four levels can be completed, progress persists, the robot reacts, tests for step logic and scoring pass, screenshots reviewed at both sizes, and it is committed.
```

## Prompt 10: Energy view, What-If Lab, Levels 5 and 6 (use Plan mode)

```
Add the Energy view (#/energy), the What-If Lab (#/lab) and Levels 5 and 6.

Energy view
- Per-machine energy over time against its own baseline, plus the plant total, with idle-running (low load but high energy) and overload flags using a z-score against the baseline.
- Waste estimate in kWh and in rupees using the illustrative tariff in config, labelled "illustrative tariff".
- A scheduling what-if: shifting start times of selected machines shows the change in peak demand.

What-If Lab
- Break any machine (any valid fault with a severity slider, or "Stop now"), or start a named scenario.
- Show the spread through the plant in the 3D scene: queues forming, machines starving or blocking, edge pulses, plus a throughput bar and a timeline of when each machine is affected, with a counter of bottles not produced.
- Compare three actions (carry on, slow the line, stop for maintenance now) by running copies of the simulator forward from the current state with the same seed for the next N hours, and show lost output, energy used and failure risk side by side. Use real simulator runs, not hard-coded outcomes.

Level 5, Energy Detective: find the two most wasteful machines among the nine by inspecting the charts, apply an action, and see the kWh saved.
Level 6, Trace the Cascade: a guided scenario in the lab where the learner reads a multi-machine alert, names the root cause (the "Likely root cause" card is available as a hint only after trying), picks an action, and is scored as an assessment on decision quality.

Unit-test the cascade timeline, the idle and overload detectors and the forward-run comparison. Reuse the framework from Prompt 9.

Done when: both pages and both levels work, numbers come from the simulator, tests pass, screenshots reviewed, and it is committed.
```

## Prompt 11: Tours (coach tour and Demo Mode)

```
Build two guided experiences.

Coach tour (first visit)
- A spotlight overlay with tooltip steps that target elements marked with `data-tour` ids. Next, back, skip, keyboard support, progress dots, replay from the top bar. Remember completion in localStorage inside try/catch.

Demo Mode (a hands-free 60-second tour for the viva)
- A button in the top bar. A pure, data-defined timeline (a list of {at, run} steps) drives camera moves, scenario presets, panel scrolling and highlights. A caption bar with a progress line shows what is happening. A visible cursor glides to targets and "clicks" them. Stop at any time returns the twin to a clean baseline.
- Story: follow the product from mixer to pallet; the chiller slowly leaks while the plain alarm stays silent and Foretwin goes Watch then Warning; the filler goes into a quality hold, the capper, labeller and packer starve and the mixer tank fills; the root-cause card names the chiller; then a sudden filler stop to show the queue and the diagnosis; then the plain alarm vs Foretwin strip and a closing summary card with the real numbers from metrics.json.
- Sound follows the user's mute settings.
- A test that runs the timeline against the real headless simulator and checks the expected state transitions happen in order.

Done when: Demo Mode runs start to finish by itself, Stop works, the test passes, checks pass, and it is committed. Note anything you could not verify.
```

## Prompt 12: Final assessment and progress (keep it light)

```
Add the final assessment and a light progress layer.

- Shift Manager assessment: a three-minute seeded shift on the plant with random faults. The learner can inspect, slow the line, schedule maintenance or stop a machine. Score output (bottles), energy used, response time and unnecessary stops. A result screen with a grade and a review of what the models flagged and when. Uses the same simulator.
- Ranks by completed levels and assessments: Apprentice, Technician, Engineer, Plant Manager. Eight small tasteful badges. A streak counter. All in localStorage inside try/catch.
- Tone: calm and professional. No confetti, no "boss", no "XP".
- Unit-test the scoring.

Done when: the assessment can be completed and scored, ranks and badges update, tests pass, screenshots reviewed, and it is committed.
```

## Prompt 13: Polish, About page, export and deploy

```
Finish the project.

- About page, with these sections:
  Objectives and methodology stages.
  Why software, not hardware: a plant-wide twin of interacting machines cannot be built as a student bench rig; software lets us model a whole plant, inject failures safely and repeatably, know the ground truth and measure results; the data interface is built so a real sensor feed can replace the simulator later.
  The plant model (simplified): the roster, zones, connections and propagation rules, stating that buffer sizes, delays and costs are illustrative numbers and the plant is not a validated model of any real plant.
  What can and cannot be predicted: gradual faults (wear, leaks) can be predicted with some lead time; sudden stops cannot, so for those the value is fast detection, diagnosis and impact.
  Assumptions and limitations: all data is simulated and no hardware is used in this phase; results demonstrate the pipeline on simulated data and do not claim real-world accuracy; fault models are simplified; failure prediction depends on how realistic the simulated degradation is; the system is advisory only; real sensor integration is future work; AR is optional and out of scope.
  Team and guide names read from a config file (leave placeholders), and the full reference list from CLAUDE.md with DOI links.
- Telemetry export (CSV and JSON) with a column or field marking every row as simulated.
- Responsive pass at 390px and an accessibility pass (focus order, aria-labels, reduced motion, captions in tours, colour never the only signal).
- Performance pass: measure draw calls and FPS and fix anything under 50 FPS on a laptop.
- Favicon (SVG), page title, description and theme-color `#F5EEDC`, a friendly 404 route.
- README: what it is, how to run, how the ML pipeline works (`npm run ml`), how to deploy to Vercel (static Vite build, no env vars).
- Run `npm run qa:shots` for every route at both sizes, review them all, fix what is wrong, then run typecheck, build and test one last time.

Done when: everything passes and a final summary lists anything not verified (real phone, real speakers, other browsers).
```

## Prompt 14: External dataset check (do this one: you told your teacher you would)

```
Before writing any code, ask me which public dataset I have downloaded into ml/external/ (for example a bearing run-to-failure set or a gearbox or predictive-maintenance benchmark) and what its license says. Do not download anything yourself.

Then add a script that computes the same style of windowed features from that dataset's vibration channel (and any other channels it has), trains and evaluates the Isolation Forest idea on it with a proper train and test split, and writes a separate "External check" block to metrics.json, labelled with the dataset name and license and clearly separate from the simulated results. Compare it with a plain fixed-threshold alarm on the same data. Show it as its own section on the Model Report page, with a note on what the dataset can and cannot tell us (it covers a single machine, not a connected plant). If the dataset does not fit our features, say so and propose the smallest honest adaptation.
```

---

## Fix-it prompts

**Make the process visuals more attractive**
```
Run the filler-stop and chiller-failure demos and screenshot the plant at a few moments. Critique honestly against the 3D look and Process visuals sections of CLAUDE.md: bottle glass and liquid look, colours of product and chilled water, motion speed and smoothness, clutter, how clearly the queue and the starved gaps read. Adjust only materials, colours, motion timing, lighting and camera framing until it feels soft, tactile and clear. Try three variations, screenshot each, pick the best and explain why.
```

**Visual polish pass**
```
Run npm run qa:shots for every route at both sizes and look at every image. List the 10 worst visual flaws, ranked (alignment, spacing against the 4-point scale, text overflow, contrast, shadow weight, label overlap, empty and loading states, 3D readability). Fix the top 8, re-run the screenshots, and show me before and after for the three biggest changes.
```

**Performance**
```
Measure draw calls and FPS with ?fps in the overview, a close-up and during a cascade on this machine. If FPS is under 55 or draw calls are over 180, find the top three causes with evidence (draw calls, shadow cost, per-frame React updates, instance updates, canvas redraws), fix them, and show before and after numbers.
```

**Bug triage**
```
Run typecheck, build, tests and qa:shots. List every console error, warning, failing test and visual glitch. Fix root causes, not symptoms. Report what is still broken.
```

**Viva notes**
```
Write docs/VIVA.md: a two-minute explanation of the project, a mermaid architecture diagram (simulator, features, Python training, exported models, browser inference, twin, training mode), the honest answer to "why simulated data", "why software and not hardware", "why a training mode", "what is the difference from a threshold alarm", "can you predict a sudden stop" and "how do you know the model works" (using the real numbers in metrics.json), and a list of 15 likely questions with short, honest answers. Do not invent any number.
```
