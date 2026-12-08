# src/sim

The bottling-plant simulator: pure, seeded TypeScript (no React, no `Math.random`, no `Date.now`). The same code runs live in the browser and headless to generate datasets. Tests sit next to the code. Full spec in `docs/sim-spec.md`.

- `types.ts`: ids, fault types, run states, sample shape
- `config.ts`: plant constants (buffers, delays, trip limits, seeds), re-exports `roster.ts` (the nine machines) and `faultCatalog.ts` (faults per type, gradual / sudden / episodic)
- `graph.ts`: the 11 typed edges, validation, material chain and supply roles
- `plant.ts`: propagation (buffers, starved / blocked, quality hold, air, conveyor, root causes)
- `machine.ts`: sensor readings for one machine; `faults.ts`: fault severity and effects
- `factory.ts`: one plant step (`stepFactory`), whole runs (`run`, `runPlant`)
- `scenario.ts`: healthy, fault, stop and named scenarios; `dataset.ts`: run plan and CSV rows
