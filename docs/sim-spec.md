# Foretwin simulation spec

All data in Foretwin is **simulated**. This document describes exactly what the simulator does, so every number in the app can be traced to an equation here. Constants live in [`src/sim/config.ts`](../src/sim/config.ts), [`roster.ts`](../src/sim/roster.ts) (machine parameters) and [`faultCatalog.ts`](../src/sim/faultCatalog.ts) (faults). If this document and the code ever disagree, the code is the truth and this file is out of date.

The plant is a **simplified beverage bottling plant**, an illustration, not a validated model of any real plant. The values are chosen to look plausible. They are not measured from, or calibrated against, any real equipment.

## 1. Principles

- **One simulator.** `src/sim` is pure TypeScript with no React, no DOM, no `Math.random`, no wall clock. A test (`purity.test.ts`) enforces this. The browser and the dataset script run the same code.
- **Seeded and reproducible.** Randomness comes from mulberry32 (32-bit state). Normal noise uses Box-Muller and always consumes exactly two uniforms, so the number of draws per step never varies.
- **Independent random streams.** Each machine, the demand process, the scenario, the fault parameters and operator stops draw from separate streams, derived from the run seed with a hash (`deriveSeed(seed, name)`). Consequence: a fault that does not change any machine's output leaves every other machine's readings bit-identical until the plant reacts. A faulty run can be compared sample by sample with the healthy run of the same seed.
- **Noise-free plant.** Buffers, product temperature and air pressure follow deterministic equations. Only the sensors and the demand are noisy.
- **Pure steps.** `stepPlant`, `stepMachine` and `stepFactory` take a state and return a new state. The RNG state is a plain number inside that state.
- Determinism holds within one JavaScript engine. Different engines may differ in the last bit of `Math.log`/`Math.cos`.

## 2. Time

| Quantity | Value |
|---|---|
| Sample time | 1 sim-minute per sample |
| Generated run length | 480 samples (8 sim-hours) |
| Live rate at 1x | 1 sample per real second |
| Live speeds | 1x, 5x, 30x, plus pause |
| Clock at t = 0 | 06:00 (used later for the energy tariff) |

The clock (`clock.ts`) turns real elapsed milliseconds into a whole number of fixed steps and carries the remainder. A single advance gives at most 120 steps. A longer gap (a background tab) is dropped rather than replayed. Pause gives no steps and clears the backlog.

## 3. The plant

### 3.1 Roster

Nine machines in three zones, one of each type:

| Id | Machine | Zone | Type | Temperature measures | Pressure measures |
|---|---|---|---|---|---|
| M1 | Syrup mixer | preparation | mixer | agitator motor housing | water inlet line pressure |
| M2 | Transfer pump | preparation | pump | pump bearing housing | discharge pressure |
| M3 | Chiller | preparation | chiller | refrigerant compressor discharge | refrigerant discharge pressure |
| M4 | Rotary filler | line | filler | carousel drive housing | product bowl pressure |
| M5 | Capper | line | capper | capping head drive | supply air pressure at the capper |
| M6 | Labeller | line | labeller | label drum drive | glue line pressure |
| M7 | Case packer | line | packer | gantry drive | supply air pressure at the packer |
| M8 | Conveyor drive | utilities | conveyor | gearbox casing | gearbox lube-oil pressure |
| M9 | Air compressor | utilities | compressor | compressor discharge | receiver air pressure |

Every machine has the same four sensor channels (temperature, vibration RMS, pressure, power), so the plant has 36 sensor channels. Load (0 to 1) is the driver and is not a sensor.

### 3.2 Graph

11 typed edges, defined once in [`src/sim/graph.ts`](../src/sim/graph.ts):

| Edge | Kind | Carries | Buffer (sim-min) | Bottles when full | Target fill |
|---|---|---|---|---|---|
| M1 → M2 | material | mixed product (mixer tank) | 40 | 400 (bottle-equivalents) | 0.6 |
| M2 → M4 | material | chilled product to the filler bowl | 8 | 80 (bottle-equivalents) | 0.5 |
| M4 → M5 | material | filled bottles (accumulation conveyor) | 6 | 24 | 0.5 |
| M5 → M6 | material | capped bottles (accumulation conveyor) | 5 | 20 | 0.5 |
| M6 → M7 | material | labelled bottles (accumulation conveyor) | 7 | 28 | 0.5 |
| M3 → M4 | utility | product cooling (product temperature) | | | |
| M9 → M5 | utility | compressed air | | | |
| M9 → M7 | utility | compressed air | | | |
| M8 → M5 | carrier | belt drive | | | |
| M8 → M6 | carrier | belt drive | | | |
| M8 → M7 | carrier | belt drive | | | |

`validateGraph` checks that every id exists, that there are no self loops or duplicate ids, that every material edge has a buffer, and that the material edges have no cycle. The module refuses to load if the graph is invalid. The material edges form one chain: **M1 → M2 → M4 → M5 → M6 → M7**. The plant code reads the roles (chiller, air source and users, carrier and carried machines) from the edges, so it never hard-codes ids.

"Bottles when full" is how many bottles the 3D scene draws on a full segment: the queue length is `round(fill × bottles)`.

## 4. Propagation

### 4.1 Units and line speed

A material buffer's content `b` is measured in **sim-minutes of rated flow**: a machine at throughput 1 moves 1 unit per sample. Capacity `C` is the buffer size in the table above, and `fill = b / C`.

The line speed `s(t)` in [0, 1] is a piecewise-constant setpoint smoothed by a first-order lag:

- A new setpoint is drawn uniformly from [0.45, 0.95] and held for 40 to 120 samples.
- `s(t+1) = s(t) + (setpoint − s(t)) / 8 + 0.01·N(0,1)`, clamped to [0, 1].

### 4.2 One sample

All rates in a sample are computed from the buffer levels at the **start** of the sample, so every machine sees the same snapshot. This guarantees that no buffer goes below 0 or above its capacity.

1. **Own state.** A machine is *failed* if its health has reached 0, and *tripped* if an operator stop is in force.
2. **Supplies** (from the plant variables at the start of the sample):
   - Filler quality hold in force → the filler is *tripped*, cause = chiller.
   - Air at an air user: `p_user = p_air × pressFactor_user`. That pressure factor is 1 unless the user has a leak of its own. The user trips (latched) when `p_user < 4.6` bar and restarts when `p_user > 5.0` bar. While running, its speed factor is

     ```
     a(p) = 1                                                  p ≥ 5.8
     a(p) = 0.4 + 0.6 · clamp((p − 4.6) / (5.8 − 4.6), 0, 1)   p < 5.8
     ```
     The cause of a trip is the compressor if the receiver pressure itself is below 5.0 bar, otherwise the user's own leak.
   - Conveyor drive down → capper, labeller and packer are *starved* at once, cause = conveyor drive. A degraded drive limits their capability to its own `rateFactor`.
3. **Material chain**, upstream to downstream, for each machine `i` not already set:

   ```
   b_in   = content of the inbound buffer   (∞ for the mixer)
   space  = C_out − content of the outbound buffer   (∞ for the packer)
   starved   if b_in ≤ 1e-9
   blocked   if space ≤ 1e-9                (starved wins if both)
   otherwise running with
     want_i     = s · (1 + 0.3 · (target_out − fill_out))     (s for the packer)
     capability = rateFactor_i · airFactor_i · carrierFactor_i
     rate_i     = clamp(min(want_i, capability, b_in, space), 0, 1)
   ```
   The speed trim `want` steers each outbound buffer towards its target, so a line recovers after a stop. In a healthy run every rate equals `s` and every buffer stays exactly at its target.
4. **Root causes.** Starvation passes downstream: a starved machine's cause is the cause of its upstream machine, or the upstream machine itself if that has no cause. Blocking passes upstream in the same way. A running machine whose capability is below `want` because of low air (receiver below 5.8 bar) or a degraded conveyor drive gets that supplier as its cause.
5. **Utilities.** Chiller throughput = its `rateFactor` when up (cooling capability). Conveyor drive throughput = `min(s, rateFactor)` when up (belt speed). Compressor throughput = `p_air / 7.0` when up.
6. **Buffers.** `b_e ← clamp(b_e + rate_from − rate_to, 0, C_e)` for each material edge.
7. **Product temperature** (C), first-order lag with time constant 12 samples:

   ```
   cool    = min(1, rateFactor_chiller / 0.6)   if the chiller is up, else 0
   target  = Ta − (Ta − 4) · cool
   T_p    ← T_p + (target − T_p) / 12
   ```
   The chiller has 40% capacity margin, so it holds 4 C until it has lost 40% of its capability. The filler trips after 10 consecutive samples with `T_p > 8` C (quality hold). The hold releases once `T_p < 7` C.
8. **Air pressure** (bar), first-order lag with time constant 4 samples:

   ```
   target = 7.0 · pressFactor_compressor   if the compressor is up, else 0
   p_air ← p_air + (target − p_air) / 4
   ```

### 4.3 What the scene reads

Every machine exposes `run_state` (running, starved, blocked, tripped, failed) and `throughput` (0 to 1). Every edge exposes `fill` (0 to 1):

| Edge kind | fill |
|---|---|
| material | buffer content / capacity |
| utility, chiller → filler | cooling delivered vs needed, `min(1, chiller throughput / 0.6)` |
| utility, compressor → user | `p_air / 7.0`, clamped to [0, 1] |
| carrier | conveyor drive throughput (belt speed) |

`stepFactory` also returns a plant snapshot: line speed, product temperature, air pressure, filler hold and all edge fills.

### 4.4 The rules in words

1. **Starvation.** If an upstream machine stops, the next one keeps running until its inbound buffer empties, then it is starved (tested to the exact sample).
2. **Blocking.** If a downstream machine stops, the one before it keeps running until its outbound buffer fills, then it is blocked. For the mixer, blocked means the tank is full: inflow stops and the agitator keeps turning at idle load.
3. **Supply loss.** Chiller loss raises the product temperature until the filler goes into a quality hold (tripped) after a delay. Air loss slows the capper and packer, then stops them. A conveyor drive stop starves the capper, labeller and packer immediately, and blocks the filler once its outbound buffer fills. The belts are stopped, so the downstream accumulation conveyors keep their bottles.

## 5. Machine equations

Symbols: `L` load, `T` true temperature, `Ta` ambient (drawn per run from [20, 28] C), `fx` the fault effects in section 6. Every channel gets Gaussian sensor noise.

**Load.**

```
running:            L = clamp(work · loadScale + 0.015·N(0,1), 0, 1);  L = L + (1 − L) · loadPin
starved or blocked: L = idleLoad      (powered, idling; the mixer agitator keeps turning)
tripped or failed:  L = 0             (off)
```

`work` is the machine's throughput for the material chain and the conveyor drive. For the utilities it is a duty:

- chiller: `0.35 + 0.6 × transfer pump throughput`
- compressor: `0.3 + 0.35 × line speed` (air demand follows the line speed setting)

Load is the control signal, so sensor dropout never affects it.

**Temperature (C).** First-order lag towards a load-dependent target, time step 1 sample:

```
target = Ta + kT · L + heat            (machine on)
target = Ta                             (machine off)
T(t+1) = T(t) + (target − T(t)) / tau
temp   = T(t+1) + σT · N(0,1)
```

Runs start at thermal steady state, so there is no warm-up transient.

**Vibration RMS (mm/s).**

```
v   = (v0 + kv · L) · vibGain + vibLoad2 · L²
σv  = (noiseRel · v + noiseAbs) · vibNoiseGain
vib = v + σv · N(0,1)
with probability impulseProb:  vib = vib · impulseGain · U(0.7, 1.3)    (impulsive faults)
vib = vib + shockAdd                                                     (shock events)
vib = max(0, vib);    machine off: vib = 0.03 · |N(0,1)|
```

**Pressure (bar).** The capper, packer and compressor read a pressure set by the plant: the air pressure at the user, or the receiver pressure. They read it like a gauge, even when the machine is off. For every other machine:

```
p     = (p0 + kp · L) · (1 − tempCoef · (T − Tnom)) · pressFactor
press = p + noiseRel · p0 · pressNoiseGain · N(0,1)
press = max(0, press);    machine off: press = 0.02 · |N(0,1)|
```

`Tnom` is the temperature at `L = 0.75` and `Ta = 24`. Only the conveyor gearbox (oil pressure) has `tempCoef > 0`: hot oil thins.

**Power (kW).**

```
energy = (e0 + ke · L²) · energyFactor · (1 + 0.02 · N(0,1))
machine off: energy = 0
```

### Constants

| Id | loadScale | idleLoad | tau | kT | σT | v0 + kv·L | vib noise rel / abs | p0 + kp·L | tempCoef | p noise rel | e0 + ke·L² (kW) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| M1 | 1 | 0.4 | 25 | 30 | 0.30 | 1.0 + 1.2L | 0.04 / 0.03 | 2.6 − 0.3L | 0 | 0.012 | 0.6 + 4.4L² |
| M2 | 0.9 | 0.1 | 10 | 22 | 0.25 | 1.3 + 1.4L | 0.05 / 0.03 | 1.0 + 2.0L | 0 | 0.015 | 0.4 + 3.0L² |
| M3 | 1 | 0.3 | 20 | 45 | 0.35 | 1.2 + 1.3L | 0.04 / 0.03 | 8.5 + 4.0L | 0 | 0.012 | 2.0 + 12L² |
| M4 | 1 | 0.2 | 30 | 26 | 0.30 | 0.8 + 1.1L | 0.04 / 0.03 | 1.2 + 0.6L | 0 | 0.012 | 1.2 + 5.5L² |
| M5 | 1 | 0.15 | 20 | 24 | 0.30 | 0.9 + 1.2L | 0.04 / 0.03 | air (7.0 nominal) | 0 | 0.010 | 0.4 + 2.2L² |
| M6 | 1 | 0.15 | 20 | 20 | 0.25 | 0.6 + 0.9L | 0.04 / 0.02 | 2.0 + 0.5L | 0 | 0.015 | 0.3 + 1.6L² |
| M7 | 1 | 0.15 | 20 | 22 | 0.30 | 1.0 + 1.4L | 0.04 / 0.03 | air (7.0 nominal) | 0 | 0.010 | 0.5 + 2.8L² |
| M8 | 1 | 0.1 | 30 | 34 | 0.30 | 0.9 + 1.3L | 0.04 / 0.03 | 1.6 + 0.4L | 0.006 | 0.012 | 0.5 + 2.0L² |
| M9 | 1 | 0.25 | 20 | 55 | 0.35 | 1.6 + 1.6L | 0.04 / 0.03 | receiver (7.0 nominal) | 0 | 0.012 | 2.5 + 8.0L² |

### Nominal values and limits per channel

`CHANNEL_SPECS` in `config.ts` derives these from the constants:

- **Nominal:** the healthy value at `L = 0.75` and 24 C.
- **Temperature limit:** full-load temperature + 12 C.
- **Vibration limit:** 1.5 × full-load vibration.
- **Pressure low limit:** 0.75 × nominal.
- **Energy limit:** 1.3 × full-load power.

| Id | temp nominal / limit (C) | vib nominal / limit (mm/s) | press nominal / low limit (bar) | energy nominal / limit (kW) |
|---|---|---|---|---|
| M1 | 46.5 / 66 | 1.90 / 3.30 | 2.38 / 1.78 | 3.08 / 6.50 |
| M2 | 40.5 / 58 | 2.35 / 4.05 | 2.50 / 1.88 | 2.09 / 4.42 |
| M3 | 57.8 / 81 | 2.17 / 3.75 | 11.50 / 8.63 | 8.75 / 18.20 |
| M4 | 43.5 / 62 | 1.63 / 2.85 | 1.65 / 1.24 | 4.29 / 8.71 |
| M5 | 42.0 / 60 | 1.80 / 3.15 | 7.00 / 5.25 | 1.64 / 3.38 |
| M6 | 39.0 / 56 | 1.27 / 2.25 | 2.38 / 1.78 | 1.20 / 2.47 |
| M7 | 40.5 / 58 | 2.05 / 3.60 | 7.00 / 5.25 | 2.07 / 4.29 |
| M8 | 49.5 / 70 | 1.88 / 3.30 | 1.90 / 1.43 | 1.63 / 3.25 |
| M9 | 65.3 / 91 | 2.80 / 4.80 | 7.00 / 5.25 | 7.00 / 13.65 |

Healthy ranges seen over 40 healthy runs (seeds 1 to 40):

| Id | temp (C) | vib (mm/s) | press (bar) | energy (kW) |
|---|---|---|---|---|
| M1 | 35 to 56 | 1.22 to 2.48 | 2.22 to 2.57 | 1.21 to 5.26 |
| M2 | 29 to 47 | 1.38 to 3.03 | 1.67 to 2.82 | 0.76 to 2.91 |
| M3 | 48 to 69 | 1.63 to 2.79 | 10.63 to 12.56 | 5.70 to 13.77 |
| M4 | 33 to 52 | 1.02 to 2.17 | 1.40 to 1.82 | 1.98 to 6.95 |
| M5 | 32 to 51 | 1.17 to 2.37 | 6.66 to 7.32 | 0.72 to 2.67 |
| M6 | 30 to 46 | 0.80 to 1.71 | 2.10 to 2.58 | 0.51 to 1.99 |
| M7 | 30 to 49 | 1.32 to 2.74 | 6.76 to 7.28 | 0.89 to 3.43 |
| M8 | 37 to 60 | 1.21 to 2.60 | 1.72 to 2.08 | 0.78 to 2.62 |
| M9 | 45 to 63 | 1.88 to 3.02 | 6.62 to 7.32 | 3.75 to 6.36 |

## 6. Faults

### 6.1 Severity and the health index

Gradual and sudden faults share one mechanism. A fault has an onset, a duration and a shape, all drawn per run from its profile. Its severity is

```
s(t) = 0                                         t < onset
s(t) = min(1, (t − onset) / duration) ^ shape     t ≥ onset
health index H = 1 − s
```

The machine **fails** when `s` reaches 1 (sample `onset + duration`). It then switches off for the rest of the run: load 0, power 0, temperature cools towards ambient. Severity follows a fixed schedule, so the failure time is known exactly and `time_to_failure` is true ground truth, not an estimate. There are no repairs within a generated run.

- **Gradual** faults degrade for at least 140 samples, which is longer than the 120-sample risk horizon, and always fail inside the 480-sample run. These can be predicted.
- **Sudden** faults have a 2 to 3 sample ramp (the event itself) and then stop the machine. Their onset is drawn from 60 to 300, leaving at least 180 samples to watch the cascade. These cannot be predicted. Their `ttf` is still written as ground truth, so the ML step must use the runs file's `mode` column to keep them out of the lead-time results.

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
| rateDrop | rateFactor = 1 − rateDrop · s (max output, cooling capability or air delivery) |

### 6.2 Profiles

Effect sizes at `s = 1`. Ranges are drawn uniformly per run.

| Fault | Mode | Onset | Duration | Shape | Effects at s = 1 | What it represents |
|---|---|---|---|---|---|---|
| bearing_wear | gradual | 40–150 | 200–320 | 1.6–2.4 | vibExp 1.6 (vibration ×5), heat +9 C, energy +12% | rolling-bearing wear |
| overheating | gradual | 60–190 | 150–280 | 1.0–1.4 | heat +42 C, energy +6% | cooling loss, winding or discharge overheating |
| pressure_drop | gradual | 60–190 | 150–280 | 1.0–1.5 | pressure −55%, heat +3 C, capability −30% | seal or impeller wear |
| overload | gradual | 60–190 | 150–280 | 1.0–1.3 | load pinned to 1, heat +22 C, vibration +60%, energy +35% | agitator overload (thick batch, dragging seal) |
| agitator_unbalance | gradual | 40–150 | 200–320 | 1.2–1.8 | vibration + 4·L² mm/s | paddle imbalance, force ∝ speed² |
| cavitation | gradual | 60–190 | 150–280 | 1.0–1.5 | pressure −35% with noise ×8, vibration noise ×5, impulses 10% at ×2.2, energy −30%, capability −35% | vapour bubbles at the impeller, or running dry |
| filter_clog | gradual | 60–190 | 150–280 | 1.2–1.8 | pressure −45%, energy −15%, heat +4 C, capability −50% | suction strainer clogging, smooth fall |
| refrigerant_leak | gradual | 60–190 | 150–280 | 1.1–1.6 | pressure −50%, heat +25 C, energy +15%, capability −75% | refrigerant escaping |
| fan_unbalance | gradual | 40–150 | 200–320 | 1.2–1.8 | vibration + 3.5·L², heat +8 C, capability −15% | condenser fan imbalance |
| valve_sticking | gradual | 60–190 | 150–280 | 1.0–1.5 | pressure noise ×5, impulses 5% at ×1.8, capability −35% | filling valves sticking |
| chuck_wear | gradual | 60–190 | 150–280 | 1.1–1.6 | vibration +50% with noise ×3.5, energy +10%, capability −30% | worn capping chucks slip |
| air_leak | gradual | 60–190 | 150–280 | 1.0–1.5 | pressure −40%, energy +45%, heat +5 C (packer: pressure −45% only) | compressed air escaping |
| pinion_pitting | gradual | 40–150 | 200–320 | 1.2–1.8 | impulses 12% at ×4, heat +7 C, energy +4% | gearbox pinion tooth-flank pitting |
| belt_overload | gradual | 60–190 | 150–280 | 1.0–1.3 | load pinned to 1, heat +15 C, vibration +30%, energy +30%, capability −20% | belt dragging, drive overloaded |
| bearing_seizure | sudden | 60–300 | 2–3 | 1 | vibration ×4, heat +10 C, energy +60%, load pinned to 1 | filler carousel bearing seizes |
| capper_jam | sudden | 60–300 | 2–3 | 1 | vibration ×2.5, energy +50%, load pinned to 1 | a cap or bottle jams the turret |
| packer_jam | sudden | 60–300 | 2–3 | 1 | vibration ×2.2, energy +40%, load pinned to 1 | a carton jams the packer |
| belt_snap | sudden | 60–300 | 2–3 | 1 | impulses at ×3, energy −50% | the belt snaps, the drive spins unloaded |

On the compressor, `pressFactor` lowers the receiver pressure for the whole plant (section 4.2, step 8). On the packer, `air_leak` lowers only the pressure the packer sees. A capability loss (`rateFactor`) slows a material machine, cuts the chiller's cooling, or limits the belt speed.

### 6.3 Which machine type gets which fault

| Type | Faults (every type also gets sensor_dropout and shock) |
|---|---|
| mixer | agitator_unbalance, overload, overheating |
| pump | cavitation, filter_clog, bearing_wear, pressure_drop |
| chiller | refrigerant_leak, fan_unbalance, overheating |
| filler | bearing_wear (carousel), valve_sticking, bearing_seizure |
| capper | chuck_wear, capper_jam |
| labeller | bearing_wear (drive) |
| packer | air_leak, packer_jam |
| conveyor | bearing_wear, pinion_pitting, belt_overload, belt_snap |
| compressor | air_leak, overheating |

`makeFault` throws if a fault is assigned to a type it does not apply to (tested).

### 6.4 Footprints

`machine.test.ts` compares each signature fault with the same-seed healthy run, over the 60 samples before the machine fails or another machine stops (whichever comes first, so the cascade does not blur the footprint). It asserts these directions:

| Machine | Fault | Footprint |
|---|---|---|
| M1 mixer | agitator_unbalance | vibration ×2 or more; temperature, pressure and energy within 3% |
| M2 pump | cavitation | pressure below ×0.85, vibration std ×2 or more, kurtosis up, energy below ×0.85 |
| M2 pump | filter_clog | pressure below ×0.85, energy down, no rise in kurtosis (smooth, no impulses) |
| M3 chiller | refrigerant_leak | pressure below ×0.85, temperature above ×1.1 |
| M8 conveyor | pinion_pitting | vibration peak ×2 or more, kurtosis up by 2 or more, temperature up |
| M9 compressor | air_leak | pressure below ×0.8, energy above ×1.2, vibration unchanged |

### 6.5 Episodic faults (no degradation)

**sensor_dropout.** 1 to 3 episodes per run, each 5 to 40 samples, never overlapping. Each episode is either:
- `nan`: temperature, vibration, pressure and energy are missing (written as empty CSV fields), or
- `flatline`: all four freeze at the last good reading.

Load is not affected. The machine itself is fine: state stays `healthy`, health index stays 1.

**shock.** 1 to 3 events per run, each 1 to 2 samples long, adding 4 to 9 mm/s to vibration. Shock is a transient, so it does **not** change the health index or state, and it must not raise an alert. The baseline alarm's 5-sample persistence ignores it (tested).

### 6.6 Operator stops

A stop over samples `[start, end)` trips the machine (no damage), then it restarts. In generated cascade runs the stop starts between samples 60 and 300 and lasts 20 to 90 samples. Stops are not faults: the stopped machine's `fault_type` is empty, but the machines it affects get `induced` with the stopped machine as `cause_machine`.

### 6.7 Live interventions (Twin page only)

`interventions.ts` lets the operator change a running plant. Generated datasets never use it.

- **Stop now:** an operator stop from the next sample until repaired (tripped, no damage).
- **Inject fault:** only faults valid for the machine type. Gradual faults use the profile's midpoint duration and shape, with the onset set back so the severity at injection equals the chosen *starting severity* (10% to 90%). The fault then keeps building until the machine fails. Sudden faults use the profile's short ramp from the next sample, whatever the slider says. Shock is one event with amplitude scaled across 4 to 9 mm/s. Sensor dropout is one `nan` episode with length scaled across 5 to 40 samples.
- **Repair:** removes every fault on the machine, ends its operator stop and clears the failed latch. It restarts on the next sample if buffers and supplies allow.

All three are pure functions of the scenario and the sample, so they stay deterministic.

**Plant summary output.** The case packer's throughput × an illustrative rated 120 bottles per minute (`OUTPUT` in config.ts), and 6 bottles per carton.

## 7. Ground-truth labels

Per machine per sample:

| Label | Meaning |
|---|---|
| `state` | `failed` from the failure sample on; `degrading` from onset until failure; otherwise `healthy`. A machine that is merely starved, blocked or tripped by another machine is `healthy`. |
| `run_state` | running, starved, blocked, tripped or failed (section 4) |
| `fault_type` | the machine's own fault: for gradual and sudden faults the name from onset on (also after failure), for episodic faults only during an event. Otherwise `induced` if another machine is limiting this one, else empty. An own fault wins over `induced`. |
| `cause_machine` | the root-cause machine when another machine is limiting this one (starved, blocked, tripped by a supply, or slowed by a supply); empty otherwise |
| `ttf` | samples until this machine fails: `fail_at − t`, 0 at and after failure. Filled for every sample of a machine that fails in the scenario, including before onset. Empty for machines that never fail. |
| `throughput` | fraction of rated output this sample, 0 to 1 |
| `buffer_in_pct` | inbound buffer fill after this sample, 0 to 100; empty for machines without an inbound material buffer (M1, M3, M8, M9) |

The health index is also computed (`health` in the live sample) but is not written to the CSV, because it is not a sensor.

## 8. Datasets

`npm run gen:data` writes to `ml/data/` (git-ignored). A split is written as `<split>.csv`. If that would pass 25 MB, it is split at run boundaries into `<split>.part1.csv`, `<split>.part2.csv` and so on, each with the header.

| File | Contents |
|---|---|
| `train.part1.csv` to `train.part3.csv` | seeds 1 to 200, 864,000 rows in total, about 69 MB |
| `test.csv` | seeds 1001 to 1060, 259,200 rows, about 21 MB |
| `train_runs.csv`, `test_runs.csv` | one row per run: kind, machine, machine type, fault type, mode, ambient, onset, fail_at, detail |

Columns of the sample files: `run_id, seed, t, machine, temp, vib, press, energy, load, state, fault_type, ttf, run_state, throughput, buffer_in_pct, cause_machine`. Missing readings are empty fields. Decimals: temperature 2, vibration 3, pressure 3, energy 3, load 3, throughput 3, buffer 1.

**Run plan** (`planRuns`):
- 30% healthy runs (60 train, 18 test).
- 20% cascade runs (40 train, 12 test), alternating:
  - a sudden fault, round-robin over the four (machine, sudden fault) pairs
  - an operator stop, round-robin over all nine machines
- The rest (100 train, 30 test) get one single fault:
  - Two in three are gradual, round-robin over all 20 (machine, gradual fault) pairs, so every pair appears in both splits.
  - The rest are episodic, with machines round-robin and sensor_dropout and shock alternating.
- The assignment is shuffled across seeds with a fixed plan seed (586), so it does not depend on noise. Fault parameters come from the run seed's `fault` stream, and stops from its `stop` stream.

The script prints runs per machine type and per fault type. In the test split, 89% of rows are `running`, 4.6% `starved`, 4.2% `blocked`, 0.6% `tripped` and 1.7% `failed`. About 9% of rows are labelled `induced`.

## 9. Baseline alarm (the baseline to beat)

`baseline-alarm.ts`, per machine, on vibration and temperature only:

- **Limits:** vibration limit = 1.5 × healthy vibration at full load. Temperature limit = healthy full-load temperature at 24 C ambient + 12 C.
- **Raise:** after 5 consecutive samples above either limit.
- **Clear:** after 10 consecutive samples with both channels below limit × 0.9 (10% hysteresis).
- **Missing readings:** NaN holds the counters; it neither raises nor clears.

| | M1 | M2 | M3 | M4 | M5 | M6 | M7 | M8 | M9 |
|---|---|---|---|---|---|---|---|---|---|
| vib limit (mm/s) | 3.30 | 4.05 | 3.75 | 2.85 | 3.15 | 2.25 | 3.60 | 3.30 | 4.80 |
| temp limit (C) | 66 | 58 | 81 | 62 | 60 | 56 | 58 | 70 | 91 |

By construction it is blind to faults that show mainly in pressure or energy (pressure_drop, air_leak, filter_clog) and to impulsive faults whose mean vibration stays low (cavitation, pitting). That is the point of comparing it against the ML models.

## 10. Energy tariff (for the energy page)

An illustrative time-of-use tariff, not a real price: 0.10 per kWh off-peak, 0.22 per kWh from 08:00 to 20:00. Energy per sample = power (kW) × 1/60 h.

## 11. Feature normalisation (for the ML step)

`src/ml/features.ts` computes the features for training data and live data with the same code.

- **Window and stride:** 60 samples, a new window every 5 samples. Labels come from the window's last sample.
- **Normalisation:** before any statistic, each channel (temp, vib, press, energy) is divided by the machine's nominal value from `CHANNEL_SPECS` (the healthy value at load 0.75 and 24 C ambient). A healthy machine at nominal load sits near 1 on every channel, so one shared model serves all nine machines (each machine has its own type, so per-type and per-machine normalisation are the same thing).
- **Per channel (24 features):** mean, population std, rms, peak (maximum), excess kurtosis (m4 / m2^2 - 3, 0 for a flat signal) and least-squares slope per sim-hour.
- **Plus:** temperature-vibration Pearson correlation, and the mean load (the operating point the other features depend on). 26 features in all.
- **Missing readings:** NaN samples are skipped. A channel with no finite reading in the window gets neutral values (mean 1, std 0, rms 1, peak 1, kurtosis 0, slope 0).
- **Healthy windows for the anomaly model:** state `healthy` and run_state running, starved or blocked. Tripped windows and the machine with an episodic fault are left out.

## 12. Known simplifications

- Relations are deliberately simple and linear or quadratic, chosen to be explainable, not physically complete.
- Machines interact only through the graph: buffers, product temperature, air pressure and the conveyor drive. A hot compressor does not heat its neighbours.
- Flow is continuous: buffers hold fractions of a minute's flow, not whole bottles. The scene rounds to whole bottles.
- The line controller is a simple proportional speed trim, not a real accumulation-control scheme.
- Degradation follows the clock, not running hours or load history.
- One fault or stop per generated run; no repairs within a generated run (the live twin allows them, section 6.7).
- Ambient temperature is constant within a run.
- Noise is Gaussian and independent from sample to sample. Real sensors have drift and correlated noise.
