# Foretwin build summary

Factual state of the repo on 2026-12-10 (HEAD d8118e0 before this file). Written from the code and from checks run on that date. "Not verified" means not run or not seen in this pass.

## 1. Run commands

| Script | What it does | Result on 2026-12-10 |
|---|---|---|
| `dev` | Vite dev server | not verified |
| `build` | `vite build` to `dist/` | pass (6.6 s); FactoryScene chunk 942 kB, warning limit raised to 1200 kB in vite.config |
| `preview` | serves `dist/` | used indirectly by qa:shots, pass |
| `typecheck` | `tsc` on app, test and node configs | pass, 0 errors |
| `test` | Vitest via scripts/run-vitest.mjs | pass: 56 files, 499 tests |
| `gen:data` | headless simulator runs to CSV (scripts/gen-dataset.ts) | not verified this pass |
| `gen:features` | window features to CSV (scripts/gen-features.ts) | not verified this pass |
| `ml` | full chain: data, features, train, evaluate, root-cause eval, export (scripts/run-ml.mjs, needs ml/.venv or Python on PATH) | not verified this pass |
| `ml:external` | MetroPT-3 external check, writes `external` into metrics.json (needs CSV in ml/external/) | not verified this pass |
| `qa:shots` | build, preview, screenshot routes at 1440x900 and 390x844 into qa/ | ran for Twin X-ray routes: 0 console errors or warnings |
| `qa:seq` | demo scenarios screenshotted at fixed sim times, checks cascade | not verified this pass |
| `qa:twin` | drives Twin page: break, stop, repair, data link, event log | not verified this pass |

## 2. Routes (hash router, src/router.ts)

| Route | Open | Contents |
|---|---|---|
| Twin | `#/` | 3D plant, scene controls, sim controls, root cause, alarm timeline, plant summary, event log, machine list, machine detail |
| Learn | `#/learn` | training mode: trail map, levels 1 to 6, Shift Manager assessment, progress |
| Energy | `#/energy` | machine power vs baseline, plant total, flags and estimated waste, scheduling what-if |
| What-If Lab | `#/lab` | start a scenario, break a machine, line output, how it spread, compare actions |
| Model report | `#/model` | metrics from metrics.json; "Real data: MetroPT-3 compressor" first (v1 and v2), then "Simulated plant" |
| About | `#/about` | objectives, why software, what can be predicted, limitations, team, references |
| Component kit | `#/kit` | UI component showcase (developer page) |
| 404 | any other hash | friendly not-found page |

Twin URL options (src/three/params.ts): `?view=M1..M9|top|overview|prep|line|utilities`, `&xray`, `&xray=all`, `&demo=states|<scenario>`, `?fps#/` for the frame-rate overlay.

## 3. Features

One line each: path · trigger · what you should see · limitation.

- **3D plant**: src/three/FactoryScene.tsx, shells/, machines/ · open `#/` · 9 clay machines on a diorama slab, fog equals the canvas colour, labels with run state in words · 60 fps on an integrated GPU not verified (headless software GL gives 9 to 10 fps).
- **Process visuals**: src/three/process/*, machines/animators/* · watch Twin at 1x · mixer level, agitator, swirl; pump beads and cavitation bubbles; chiller fan, loop, frost, warm product; filler carousel and streams; capper heads; labeller; packer gantry and pallet; conveyor belt; compressor needle, air pulses, leak puffs · not visually checked per machine in this pass.
- **Bottle flow and queues**: src/three/process/bottleLine.ts, queueLayout.ts · Twin, or Capper jam scenario · persistent bottles at constant belt speed, queue builds behind a stopped machine · fallback adds or removes bottles mid-line after stop/repair (22 at 1x, 79 at 30x over 2 min in a test); pile can trail the buffer level by up to 4 bottles (spec: 1).
- **Machine detail panel**: src/ui/twin/MachineDetail.tsx · click a machine or a row in the machine list · same layout for all nine: name, run state, vibration gauge, temp/pressure/power tiles, 60-sample strip charts with fixed limits, simulated fault line, "Show simulator ground truth" toggle, alert panel, "Try it: break this machine" · values per machine not checked one by one.
- **Machine action card**: src/ui/twin/MachineCard.tsx, MachineActions.tsx · click a machine in 3D · Stop now, Inject fault (type-valid faults, severity), Repair · not verified this pass.
- **X-ray**: src/three/xray/*, machines/Machine.tsx · X-ray switch top right of the scene; "All" button for every machine · all nine machines have internals; shell turns translucent; levels, spin, fault glow, starved/blocked rings · seen on M2, M3, M5, M9 and all-at-once; fault and starved/blocked visuals not seen; 166 draw calls in overview with All (86 without).
- **Live twin and event log**: src/ui/liveSim.ts, liveCore.ts, twin/EventLog.tsx · Twin page · sim clock ticks, newest-first log of state changes, faults, stops, repairs, link changes · not verified this pass.
- **Sim controls and scenarios**: twin/SimControls.tsx, ScenarioBar.tsx · Pause, 1x/5x/30x, Reset, scenario chips (Normal baseline, Filler stop, Capper jam, Chiller failure, Conveyor drive pitting, Compressor air loss) · seen in screenshots; scenario runs not verified this pass.
- **Data-link cut**: SimControls.tsx, StaleBadge.tsx · "Data link" switch · twin freezes, "Stale for mm:ss" badge, plant keeps running · not verified this pass (covered by qa:twin).
- **Alerts and root cause**: src/ml/monitor.ts, rootcause.ts, twin/AlertPanel.tsx, RootCauseCard.tsx, Toasts.tsx, AlarmTimeline.tsx · inject a fault or start a scenario · alert level, scores, top signals, suggestion, trend estimate ("illustrative estimate, not remaining useful life"), likely root cause with chain, toasts, plain alarm vs Foretwin timeline · not verified this pass.
- **Model Report**: src/ui/pages/model/ModelPage.tsx, metrics.ts · `#/model` · baseline vs model table (v2 and v1 columns), confusion matrices, lead-time strips, recall by type, sudden faults, feature importances, method · shows "Model not trained yet" if metrics.json is missing · not seen this pass.
- **External check section**: src/ui/pages/model/ExternalCheck.tsx · bottom of `#/model` · MetroPT-3 results, licence, attribution, limits · not seen this pass.
- **What-If Lab**: src/ui/pages/lab/*, src/lab/* · `#/lab` · scenario start, break a machine, line output, spread, compare actions (repair / slow / carry on as forward simulator runs) · not verified this pass.
- **Energy view**: src/ui/pages/energy/*, src/energy/* · `#/energy` · power vs healthy baseline, plant total, flags with estimated waste at an illustrative tariff, scheduling what-if · not verified this pass.
- **Training mode**: src/learn/*, src/ui/pages/learn/* · `#/learn` · levels 1 Meet the Twin, 2 Clean the Signal, 3 Spot the Anomaly, 4 Predict the Failure, 5 Energy Detective, 6 Trace the Cascade, plus Shift Manager assessment; each level read, explore, task, three-question quiz (enforced by learn.test.ts), recap, reference · not walked through this pass.
- **Demo Mode**: src/demo/*, src/ui/demo/* · "Demo" button in top bar · 60-second captioned tour with cursor and highlight, closing card with numbers from metrics.json · not verified this pass.
- **Coach tour**: src/ui/tour/* · first visit, or compass "Replay tour" button · spotlight steps with back/next/skip; disabled during Demo Mode · not verified this pass.
- **Sound**: src/audio/* · speaker button, sound settings (volume, sound, alarms) · synthesised hums, conveyor, clinks, alarm chimes; starts on first user gesture · not heard this pass.
- **Telemetry export**: src/ui/live/telemetry.ts · CSV or JSON under "Export received telemetry" · last 24 sim-hours of sensor readings and run state, marked simulated, no ground truth · not verified this pass.
- **About page**: src/ui/pages/about/* · `#/about` · pipeline stages, plant model, limitations, references · not seen this pass.

## 4. Numbers (public/models/metrics.json, generated 2026-12-08, label "on simulated held-out runs")

Setup: test seeds 1001 to 1060; test runs fault 30, healthy 18, sudden 6, stop 6; model v2; risk horizon 120; alert = score at or above its machine type's threshold in 3 consecutive windows; baseline = fixed vibration and temperature limits, 3 consecutive windows.

| Gradual faults | Model (v2) | Baseline |
|---|---|---|
| Window precision | 0.3289 | 1.0000 |
| Window recall | 0.1557 | 0.1441 |
| Window F1 | 0.2114 | 0.2519 |
| Confusion tp/fp/fn/tn | 147/300/797/43208 | 136/0/808/43508 |
| Events detected (of 20) | 11 (recall 0.55) | 9 (recall 0.45) |
| Lead time median / p10 (sim-min) | 91 / 27 | 75 / 42.2 |
| Plant-level lead time median / p10 | 96 / 29 | 87 / 72.6 |
| False alarms per sim-day (18 healthy runs, 5.26 plant sim-days) | 2.28 | 0 |

- Risk model: ROC-AUC 0.9956, PR-AUC 0.8783, 28557 windows, 480 positives (rate 0.0168), horizon 120.
- Sudden faults (6 runs): model flagged 5, delay median 45, p10 27 (values 45, 51, 49, 17, 42); baseline flagged 0.
- Episodic: shock 5 runs, sensor_dropout 5 runs; model and baseline alerted 0 on each.
- Root cause (12 runs: 6 sudden, 6 stop): top-1 accuracy 1.0; after 30 min 1.0 (11 runs); detection delay median 5, p10 0.4, p90 11.4.
- v1 model (kept for comparison): window F1 0.0203, event recall 0.15, false alarms 0/day, lead median 33.
- Top features (risk): vib_peak 0.184, vib_mean 0.093, press_slope 0.070, temp_slope 0.067, vib_rms 0.064.
- Thresholds: 99th percentile of healthy validation scores per machine type and regime (running default 0.6133, idle default 0.6057).
- Caveats shown in the app: "on simulated held-out runs"; "These are held-out simulated runs, not a claim about real machines"; sudden faults "Detection delay after the stop, no lead time".

External check v1: fixed baseline (metrics.json `external`, unchanged), label "small-sample check on real data, not an accuracy claim":
- Dataset: MetroPT-3, UCI dataset 791, CC BY 4.0; Davari et al. 2021 (IEEE DSAA), Veloso et al. 2022 (Scientific Data).
- Data: 1,516,948 rows, 2020-02-01 to 2020-09-01, median interval 10 s, 160 gaps over 1 h, resampled to 1-min means, 52,876 windows.
- Split: fit 2020-02-01 to 02-23 (5415 healthy windows), validation 02-23 to 03-01 (1475), test 03-01 to 09-01 (41,843 windows, 975 failure, 32,872 healthy, 114.1 healthy days).
- Isolation Forest (threshold 0.5470): precision 0.0511, recall 0.9959, F1 0.0973, 8.35 false alarms/day, alert share on healthy 0.548.
- Baseline (oil temp > 59.01 C or TP3 < 8.680 bar): precision 0.0364, recall 0.9959, F1 0.0703, 1.93 false alarms/day, alert share on healthy 0.781.
- Lead hours per failure (model / baseline): #1 156.7 / 159.3; #2 165.8 / 165.8; #3 167.9 / 167.9 (at 7-day look-back limit); #4 166.1 / 166.1.
- Limits shown in the app: one compressor, no cascades; no vibration channel; four air-leak reports only; pre-failure time unlabelled; seasonal drift (oil temp median 56.7 C in Feb, 66.9 C in Jul) so both detectors alert through much of the test period and lead times mostly reflect the 7-day look-back; small-sample check, not an accuracy claim.

External check v2: adaptive baseline (metrics.json `external_v2`, ml/external_v2.py), label "designed after seeing v1 (exploratory); four failures only; not an accuracy claim":
- Adds COMP duty features (loaded / unloaded fraction, load cycles); each feature normalised by median and MAD over the 14 days ending 7 days before the window, reference within 3 days of a failure left out, windows with under 7 days of reference skipped. Fit 1653, validation 1475 healthy windows (February); test 32,098 of 41,843 windows scored, run once.
- Isolation Forest: precision 0.158, recall 0.996, 2.05 false alarms/day, alert share on healthy 0.17 (v1: 0.051, 0.996, 8.35, 0.55).
- Fixed threshold on the same adaptive baseline: precision 0.097, recall 0.994, 2.77 false alarms/day, alert share 0.30.
- Lead hours per failure (IF / fixed): #1 131.8 / 131.6; #2 165.8 / 165.8; #3 154.3 / 167.9 (limit); #4 164.4 / 165.7. IF alert share in the week before: 22 %, 65 %, 7 %, 20 %, so the lead times are still not clean early warnings.

## 5. Honesty audit

- "game", "boss", "XP" in src, index.html, public, docs: 0 hits in UI text (only the test that forbids them, src/learn/learn.test.ts:35).
- "All data is simulated" top-bar pill: removed on 2026-12-10 at the owner's request (CLAUDE.md rule 1 updated). The statements below remain.
- Other simulated statements: About (limitations, pipeline), Energy page intro, Lab compare panel, Model method card, Model page "Simulated plant" section header, Alarm timeline, Machine detail fault line, Sim controls export label, telemetry file header and file name, Demo closing card, Learn levels 1 and 2, Shift view and result.
- Hard-coded numbers in UI that are not metrics: level 2 target "91 % reduction" and noise "8 % of nominal" (task parameters); badge "Steady line" at 85 % output; level 6 "slow = line speed 70 %"; level 2 RMSE task; illustrative tariff in src/sim/config.ts (TARIFF). No model metric found hard-coded; Model page, Demo closing card and About read metrics.json or describe method only.
- Claims to watch: src/learn/levels/level4.ts:6 says "a real simulated chiller leak" and level6.ts:11 "a real seeded run" (wording could be heard as real data); level4 "for hours before it failed" is not checked against the level's run here. Model beats baseline on event recall (0.55 vs 0.45) and lead time, but not on window F1 (0.21 vs 0.25) or false alarms (2.28/day vs 0); do not say "beats the baseline" without that split.

## 6. Skipped, partial or different from CLAUDE.md

- docs/VIVA.md listed in the layout: missing.
- Bottle pile-up "within one bottle": partial, can trail by up to 4 bottles during changes; fallback re-seeds bottles mid-line after stop/repair.
- 60 fps on integrated GPU: not verified. Draw calls: 86 overview, 166 with X-ray All (limit 180); "8 or fewer per machine" not measured.
- Model vs "baseline to beat": mixed (see section 5). Window precision/recall are low (0.33 / 0.16).
- External check precision on real data is about 5 % for v1 (seasonal drift) and about 16 % for v2 (adaptive baseline, exploratory).
- Screenshots at both sizes with two refinement passes: done for X-ray work only in this pass; other routes not re-checked.
- Test on a real phone: not done.
- docs/build-summary.md: this file (earlier attempt was interrupted).

## 7. Demo risks (most likely first)

1. Low frame rate on the demo laptop: use Overview, keep X-ray on one machine (not All), close other tabs, lower window size.
2. Sound silent: browsers need a click first; press "Tap to enable sound" or the speaker button before starting.
3. Old progress or tour state from rehearsal (localStorage): use a private window or clear site data before the demo.
4. Data link left cut (stale badge, frozen numbers): switch "Data link" back on.
5. Bottles appearing or vanishing mid-line after stop/repair at 30x: demo cascades at 1x or 5x; explain it is a visual reconciliation, the numbers come from the simulator.
6. Asked "is the model better than a threshold alarm?": answer with the split (more faults caught and earlier, more false alarms, lower window F1), from the Model page.
7. Asked about real-world accuracy: point to the External check limits (v1 5 % and v2 16 % precision, seasonal drift, four failures) and the simulated pill.
8. Model page shows "Model not trained yet": public/models/*.json are committed; check `git status` and rebuild; run `npm run ml` only if files are missing (needs Python env).
9. Demo Mode and coach tour clash or a step misses its target: press Stop on the caption bar and drive the scenario chips by hand.
10. Asked why there is no "simulated" badge on screen: it was removed on request; point to the About limitations, Model page caveats and the export file header.
