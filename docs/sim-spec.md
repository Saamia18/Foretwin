# Foretwin simulation spec

All data in Foretwin is **simulated**. This document describes exactly what the simulator does, so every number in the app can be traced to an equation here. Constants live in [`src/sim/config.ts`](../src/sim/config.ts); if this document and the config ever disagree, the config is the truth and this file is out of date.

The values are chosen to be *plausible* for a small bench-scale line built around a 0.5 HP class induction motor. They are not measured from, or calibrated against, any real plant.

## 1. Principles

- **One simulator.** `src/sim` is pure TypeScript with no React, no DOM, no `Math.random`, no wall clock. A test (`purity.test.ts`) enforces this. The browser and the dataset script run the same code.
- **Seeded and reproducible.** Randomness comes from mulberry32 (32-bit state). Normal noise uses Box-Muller and always consumes exactly two uniforms, so the number of draws per step never varies.
- **Independent random streams.** Each machine, the demand process, the scenario and the fault parameters draw from separate streams, derived from the run seed with a hash (`deriveSeed(seed, name)`). Consequence: adding a fault to one machine leaves every other machine's readings bit-identical until the fault changes the line (for example by stopping it). It also means a faulty run can be compared sample by sample with the healthy run of the same seed.
- **Pure steps.** `stepMachine` and `stepFactory` take a state and return a new state. The RNG state is a plain number inside that state.
- Determinism holds within one JavaScript engine. Different engines may differ in the last bit of `Math.log`/`Math.cos`, so a run in Firefox may differ very slightly from the same run in Node or Chrome.

## 2. Time

| Quantity | Value |
|---|---|
| Sample time | 1 sim-minute per sample |
| Generated run length | 480 samples (8 sim-hours) |
| Live rate at 1x | 1 sample per real second |
| Live speeds | 1x, 5x, 30x, plus pause |
| Clock at t = 0 | 06:00 (used later for the energy tariff) |

The clock (`clock.ts`) turns real elapsed milliseconds into a whole number of fixed steps and carries the remainder. A single advance gives at most 120 steps; a longer gap (a background tab) is dropped rather than replayed. Pause gives no steps and clears the backlog.

## 3. The line

Upstream to downstream:

| Id | Machine | Pressure channel measures |
|---|---|---|
| M1 | Air compressor | receiver line pressure |
| M2 | Centrifugal slurry pump | discharge pressure |
| M3 | Induction motor (0.5 HP class) | bearing lube-oil pressure |
| M4 | Helical gearbox | gear lube-oil pressure |

Small motors are often grease-lubricated. Here M3 is modelled with an oil-fed bearing housing, so that every machine has the same four channels.

**Dependency rule.** If a machine is *failed* or *stopped* (planned stop in the scenario), every machine downstream of it is *starved*. A starved machine stays powered but idles at load 0 with throughput 0. Its labels are unaffected: it is still "healthy", just starved. There are no buffers between machines and no blocking of upstream machines.

**Throughput** of a machine = its load if it is running and not starved, else 0 (fraction of rated output).

## 4. Line demand and load

Line demand `d(t)` in [0, 1] is a piecewise-constant setpoint smoothed by a first-order lag:

- A new setpoint is drawn uniformly from [0.45, 0.95] and held for 40 to 120 samples.
- `d(t+1) = d(t) + (setpoint − d(t)) / 8 + 0.01·N(0,1)`, clamped to [0, 1].

Each machine's load:

```
load = clamp(d · loadScale + 0.015·N(0,1), 0, 1)        when running and not starved
load = load + (1 − load) · loadPin                         overload fault pulls it towards 1
load = 0                                                    when starved, stopped or failed
```

`loadScale` is 0.95 (M1), 0.90 (M2), 1.0 (M3), 1.0 (M4). The load column is the control signal, so it is never affected by sensor dropout.

## 5. Machine equations

Symbols: `L` load, `T` true temperature, `Ta` ambient (drawn per run from [20, 28] C), `fx` the fault effects in section 6. Every channel gets Gaussian sensor noise.

**Temperature (C).** First-order lag towards a load-dependent target, time step 1 sample:

```
target = Ta + kT · L + heat            (machine on)
target = Ta                             (machine off)
T(t+1) = T(t) + (target − T(t)) / tau
temp   = T(t+1) + σT · N(0,1)
```

Runs start at thermal steady state, so there is no warm-up transient.

**Vibration RMS (mm/s).** Grows linearly with load, multiplied by the fault gain, plus an unbalance term that grows with load squared:

```
v   = (v0 + kv · L) · vibGain + vibLoad2 · L²
σv  = (noiseRel · v + noiseAbs) · vibNoiseGain
vib = v + σv · N(0,1)
with probability impulseProb:  vib = vib · impulseGain · U(0.7, 1.3)    (impulsive faults)
vib = vib + shockAdd                                                     (shock events)
vib = max(0, vib);    machine off: vib = 0.03 · |N(0,1)|
```

**Pressure (bar).** A nominal value with a small load term. For oil pressure (M3, M4), hot oil thins, so pressure falls by `tempCoef` per C above the machine's nominal temperature (`Ta = 24`, `L = 0.75`). Faults scale it down:

```
p     = (p0 + kp · L) · (1 − tempCoef · (T − Tnom)) · pressFactor
press = p + noiseRel · p0 · pressNoiseGain · N(0,1)
press = max(0, press);    machine off: press = 0.02 · |N(0,1)|
```

**Power (kW).** A fixed base plus a term in load squared, scaled by a fault penalty:

```
energy = (e0 + ke · L²) · energyFactor · (1 + 0.02 · N(0,1))
machine off: energy = 0
```

### Nominal constants

| | M1 compressor | M2 slurry pump | M3 motor | M4 gearbox |
|---|---|---|---|---|
| tau (samples) | 20 | 10 | 25 | 30 |
| kT (C at full load) | 55 | 22 | 36 | 34 |
| σT (C) | 0.35 | 0.25 | 0.30 | 0.30 |
| v0 + kv·L (mm/s) | 1.6 + 1.6L | 1.3 + 1.4L | 0.5 + 0.9L | 0.9 + 1.3L |
| vib noise rel / abs | 0.04 / 0.03 | 0.05 / 0.03 | 0.04 / 0.02 | 0.04 / 0.03 |
| p0 + kp·L (bar) | 7.2 − 0.4L | 0.8 + 1.6L | 1.0 + 0.2L | 1.6 + 0.4L |
| tempCoef (per C) | 0 | 0 | 0.006 | 0.006 |
| pressure noise rel | 0.012 | 0.015 | 0.012 | 0.012 |
| e0 + ke·L² (kW) | 0.25 + 1.0L² | 0.15 + 0.6L² | 0.08 + 0.42L² | 0.03 + 0.03L² |

The motor draws about 0.5 kW at full load, consistent with a 0.37 kW (0.5 HP) output rating. The gearbox has no motor of its own, so its "energy" is a small lube-pump load plus mesh losses.

Healthy ranges seen over 40 healthy runs (seeds 1 to 40): M1 temp 45 to 77 C, vib 1.9 to 3.5 mm/s, 6.6 to 7.3 bar, 0.37 to 1.22 kW. M2 29 to 47 C, 1.4 to 3.0 mm/s, 1.3 to 2.3 bar, 0.22 to 0.65 kW. M3 37 to 62 C, 0.7 to 1.6 mm/s, 1.05 to 1.25 bar, 0.14 to 0.52 kW. M4 37 to 59 C, 1.2 to 2.5 mm/s, 1.7 to 2.1 bar, 0.03 to 0.06 kW.

## 6. Faults

### 6.1 Progressive faults and the health index

A progressive fault has an onset, a duration and a shape, all drawn per run from the fault's profile. Its severity is

```
s(t) = 0                                         t < onset
s(t) = min(1, (t − onset) / duration) ^ shape     t ≥ onset
health index H = 1 − s
```

`shape > 1` means a slow start and a fast end. The machine **fails** when `s` reaches 1 (sample `onset + duration`). It then switches off for the rest of the run: load 0, power 0, temperature cools towards ambient. Severity follows a fixed schedule, so the failure time is known exactly. That makes `time_to_failure` true ground truth, not an estimate. Degradation progresses with time, not with running hours.

Every effect scales with `s`:

| Effect | Formula |
|---|---|
| heat | temperature target + heat · s |
| vibRel, vibExp | vibGain = (1 + vibRel · s) · exp(vibExp · s) |
| vibLoad2 | vibration + vibLoad2 · s · L² |
| vibNoise | vibNoiseGain = 1 + vibNoise · s |
| impulseProb, impulseGain | impulse chance = impulseProb · s, size = 1 + impulseGain · s |
| pressDrop | pressFactor = 1 − pressDrop · s |
| pressNoise | pressNoiseGain = 1 + pressNoise · s |
| energyRel | energyFactor = 1 + energyRel · s |
| loadPin | loadPin = min(1, loadPin · s) |

Profiles (effect sizes at s = 1; ranges are drawn uniformly per run):

| Fault | onset | duration | shape | Effects at s = 1 |
|---|---|---|---|---|
| bearing_wear | 40–150 | 200–320 | 1.6–2.4 | vibExp 1.6 (vibration ×5), heat +9 C, energy +12% |
| overheating | 60–200 | 140–240 | 1.0–1.4 | heat +42 C, energy +6% |
| pressure_drop | 60–200 | 140–260 | 1.0–1.5 | pressure −55%, heat +3 C |
| overload | 60–200 | 140–240 | 1.0–1.3 | load pinned to 1 after 25% of the ramp, heat +22 C, vibration +60%, energy +35% |
| air_leak | 60–190 | 160–280 | 1.0–1.5 | pressure −40%, energy +45%, heat +5 C |
| cavitation | 60–190 | 160–280 | 1.0–1.5 | pressure −35% with noise ×8, vibration noise ×5, impulses 10% at ×2.2, energy −30% |
| rotor_unbalance | 40–150 | 200–320 | 1.2–1.8 | vibration + 4 · L² mm/s, nothing else |
| pinion_pitting | 40–150 | 200–320 | 1.2–1.8 | impulses 12% at ×4, heat +7 C, energy +4% |

Two guarantees, checked in `config.test.ts`:
- Every progressive fault degrades for at least 140 samples, which is longer than the 120-sample risk horizon. Any sample labelled "fails within 120" therefore lies inside the visible degradation.
- Onset + duration < 480, so every failure lands inside the run.

### 6.2 Signature faults and their footprints

Each machine has one fault that only it can get, with its own pattern across the four channels. These are measured ratios, fault run ÷ same-seed healthy run, over the 60 samples before failure, for seeds 7 and 42. `machine.test.ts` asserts the direction of each footprint for seed 7. Exact sizes vary by run.

| Machine | Fault | What it represents | Footprint |
|---|---|---|---|
| M3 motor | rotor_unbalance | mass imbalance on the rotor; centrifugal force ∝ speed² | vibration ×2.7–3.1, temperature, pressure and energy within 1% |
| M2 slurry pump | cavitation | vapour bubbles collapsing at the impeller (or dry-run starvation) | pressure ×0.7 and fluctuating, vibration std ×3.6–7.8, kurtosis 2.4–2.7 → 3.9–16, energy ×0.75 |
| M4 gearbox | pinion_pitting | tooth-flank pitting gives an impulse at each damaged mesh | vibration peak ×3.9–4.0, kurtosis 2.3–2.9 → 8–15, temperature +9–10% |
| M1 compressor | air_leak | compressed air escaping; the compressor works harder to hold pressure | pressure ×0.66–0.67, energy ×1.4, vibration unchanged |

The generic faults, for comparison: bearing wear raises vibration ×3.6–3.7 (smoothly, without impulses) with a smaller rise in temperature and energy; overheating changes almost only temperature; pressure drop changes almost only pressure; overload raises temperature, vibration and energy together and pins load at 1.

### 6.3 Which machine gets which fault

| Fault | M1 | M2 | M3 | M4 |
|---|---|---|---|---|
| bearing_wear | ✓ | ✓ | ✓ | ✓ |
| overheating | ✓ | | ✓ | ✓ |
| pressure_drop | | ✓ | ✓ | ✓ |
| overload | | | ✓ | ✓ |
| air_leak | ✓ | | | |
| cavitation | | ✓ | | |
| rotor_unbalance | | | ✓ | |
| pinion_pitting | | | | ✓ |
| sensor_dropout | ✓ | ✓ | ✓ | ✓ |
| shock | ✓ | ✓ | ✓ | ✓ |

Pressure drop on M3/M4 means loss of lube-oil pressure; on M2 it is loss of discharge pressure (for example impeller wear). Overload only applies to the driven mechanical parts. The compressor keeps air_leak as its pressure fault.

### 6.4 Episodic faults (no degradation)

**sensor_dropout.** 1 to 3 episodes per run, each 5 to 40 samples, never overlapping. Each episode is either:
- `nan`: temperature, vibration, pressure and energy are missing (written as empty CSV fields), or
- `flatline`: all four freeze at the last good reading.

Load is not affected. The machine itself is fine: state stays `healthy`, health index stays 1. `fault_type` is `sensor_dropout` only during the episodes.

**shock.** 1 to 3 events per run, each 1 to 2 samples long, adding 4 to 9 mm/s to vibration. Shock is a transient, so it does **not** change the health index or state, and it must not raise an alert. The baseline alarm's 5-sample persistence ignores it (tested). `fault_type` is `shock` only during the event samples.

## 7. Ground-truth labels

Per machine per sample:

| Label | Meaning |
|---|---|
| `state` | `failed` from the failure sample onwards; `degrading` from onset until failure; otherwise `healthy` (including starved machines, dropout and shock) |
| `fault_type` | progressive faults: the fault name from onset onwards (also after failure). Episodic faults: the name only during an event. Otherwise empty. |
| `ttf` | samples until this machine fails: `fail_at − t`, 0 at and after failure. Filled for every sample of a machine that fails in the scenario, including before onset (it is the true time to failure). Empty for machines that never fail. |

The health index is also computed (`health` in the live sample) but is not written to the CSV, because it is not a sensor.

## 8. Datasets

`npm run gen:data` writes to `ml/data/` (git-ignored):

| File | Contents |
|---|---|
| `train.csv` | seeds 1 to 200, 384,000 rows, about 23.5 MB |
| `test.csv` | seeds 1001 to 1060, 115,200 rows, about 7.3 MB |
| `train_runs.csv`, `test_runs.csv` | one row per run: machine, fault_type, ambient, onset, fail_at, event detail |

Columns of the sample files: `run_id, seed, t, machine, temp, vib, press, energy, load, state, fault_type, ttf`. Missing readings are empty fields. Decimals: temperature 2, vibration 3, pressure 3, energy 3, load 3.

**Run plan.**
- 40% of runs are healthy (80 train, 24 test).
- Every other run gets exactly one fault. Fault types are assigned round-robin, so they are spread evenly: 12 each in train, 3 or 4 each in test.
- Within a fault type, machines are assigned round-robin over the eligible machines.
- The assignment is shuffled across seeds with a fixed plan seed (586), so it does not depend on noise.
- Fault parameters (onset, duration, shape, events) come from the run seed's `fault` stream.

In the generated data, every progressive-fault run fails inside its 480 samples. About 3% of rows are "fails within the next 120 samples and not yet failed" and about 3.3% are post-failure rows.

## 9. Baseline alarm (the baseline to beat)

`baseline-alarm.ts`, per machine, on vibration and temperature only:

- **Limits:**
  - vibration limit = 1.5 × healthy vibration at full load
  - temperature limit = healthy full-load temperature at 24 C ambient + 12 C
- **Raise:** after 5 consecutive samples above either limit.
- **Clear:** after 10 consecutive samples with both channels below limit × 0.9 (10% hysteresis).
- **Missing readings:** NaN holds the counters; it neither raises nor clears.

| | vib limit (mm/s) | temp limit (C) |
|---|---|---|
| M1 | 4.80 | 91 |
| M2 | 4.05 | 58 |
| M3 | 2.10 | 72 |
| M4 | 3.30 | 70 |

By construction it is blind to faults that show mainly in pressure or energy (pressure_drop, air_leak) and to impulsive faults whose mean vibration stays low (cavitation, pitting). That is the point of comparing it against the ML models.

## 10. Energy tariff (for the energy page)

An illustrative time-of-use tariff, not a real price: 0.10 per kWh off-peak, 0.22 per kWh from 08:00 to 20:00. Energy per sample = power (kW) × 1/60 h.

## 11. Feature normalisation (for the ML step)

The ML spec normalises windowed features by each machine's nominal baseline in `config.ts`, so that one shared model serves all four machines. The exact choice will be documented here when `src/ml/features.ts` is written.

## 12. Known simplifications

- Relations are deliberately simple and linear or quadratic, chosen to be explainable, not physically complete.
- Machines do not interact except through starvation. A failing coolant pump does not heat the motor.
- Degradation follows the clock, not running hours or load history.
- One fault per generated run; no repairs within a run.
- Ambient temperature is constant within a run.
- Noise is Gaussian and independent from sample to sample. Real sensors have drift and correlated noise.
