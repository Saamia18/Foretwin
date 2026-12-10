# src/three

The 3D diorama of the bottling plant (react-three-fiber). Matte clay look, procedural geometry, no downloaded assets. Everything that moves or changes colour is read from the props (`machines`, `edges`) in `useFrame` through refs, so nothing is rebuilt per frame.

## Where things come from
- **Roster, zones, connections:** `src/sim` (`MACHINES`, `MACHINE_IDS`, `EDGES`, `MATERIAL_CHAIN`, `ROLES`). Nothing here hard-codes a machine id.
- **`plantLayout.ts`** (pure): slab, footprints per machine type, positions computed from the graph (the material chain on the front row; the chiller between the pump and filler; the compressor between its air users; the conveyor drive in front of the belt), the conveyor and its bottle segments.
- **`routes.ts`** (pure): pipe polylines per edge from each shell's port constants. Product (teal) passes through the heat exchanger; the chilled-water loop is pale blue; air lines are sage. Carrier edges are the belt.
- **`layout.ts`** (pure): camera presets (`overview`, `top`, `prep`, `line`, `utilities`, one per machine) fitted to the canvas aspect.
- **`queueLayout.ts`** (pure): `round(fill x capacity)` bottles packed at the downstream end of a segment.

## Machines
- `shells/<type>.ts` build each machine type's geometry once: static parts merged per material, plus **keyed** parts (separate meshes) that the next step animates: filler carousel, star-wheels and bowl liquid; mixer agitator and liquid; capper turret; labeller rolls; packer arm and carton stack; chiller fan and heat-exchanger plate (frost material); compressor flywheel and needle; conveyor-drive gears (X-ray only). At most 7 meshes per machine (`shells.test.ts`).
- `machines/Machine.tsx` renders any shell, with the status glow ring, heat tint, jitter and stopped look (`useMachineFx`). Liquids with a `level` follow their buffer's edge fill.
- `machines/Pucks.tsx`: all sensor pucks and status LEDs as two instanced meshes.

## Connections
- `Pipes.tsx`: one merged mesh per process colour.
- `Conveyor.tsx`: belt, frame, guide rails, drive shaft. Belt scroll speed = the conveyor drive's throughput, damped (winds down over about a second).
- `Bottles.tsx`: instanced glass, product, caps (after the capper) and labels (after the labeller).

## URL parameters
`#/?view=<M1..M9|top|overview|prep|line|utilities>`, `&demo=states` (a frozen filler failure), `&xray` (X-ray of the selected machine: its shell turns translucent and the internals from `xray/defs.ts` show; `&xray=all` x-rays every machine, as does the "All" button), and `?fps#/` for the frame-rate and draw-call overlay.

## Budget
About 140 draw calls including the shadow pass (measured with `?fps`); the limit is 180.
