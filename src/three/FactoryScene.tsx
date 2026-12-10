/**
 * The tabletop bottling-plant diorama. Procedural geometry only. Lazy-loaded by the Twin page.
 * `machines` and `edges` are copied into refs and read every frame, so prop updates never rebuild geometry.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { NeutralToneMapping } from 'three';
import { Base } from './Base';
import { Conveyor } from './Conveyor';
import { Pipes } from './Pipes';
import { CameraRig } from './CameraRig';
import { FollowCamera } from './FollowCamera';
import { FpsOverlay, FpsProbe } from './FpsOverlay';
import { Labels } from './Labels';
import { Minimap } from './Minimap';
import { fpsEnabled } from './params';
import { SceneControls } from './SceneControls';
import { FrameloopManager, desiredFrameloop, useReducedMotion } from './hooks';
import { Lights } from './Lights';
import { ProcessSystem } from './process/ProcessSystem';
import { conveyorEmitter } from './process/emitters';
import { XrayLayer } from './xray/XrayLayer';
import { fillerEmitter } from './process/fillerEmitter';
import { prepEmitter } from './process/prepEmitter';
import { finishEmitter } from './process/finishEmitter';
import { failureEmitter } from './process/failureEmitter';
import { MotionDriver, initMotion, type MachineMotion } from './process/MotionDriver';
import type { BeltMotion } from './process/motion';
import { MACHINE_IDS } from '../sim/types';
import { Machine } from './machines/Machine';
import { Pucks } from './machines/Pucks';
import { tokenHex } from './palette';
import type { EdgeVisuals, MachineVisuals, PlantVisual } from './types';

/** Marks the wrapper ready after a few rendered frames (used by the screenshot script). */
function ReadySignal({ onReady }: { onReady: () => void }) {
  const frames = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const id = setInterval(invalidate, 50);
    return () => clearInterval(id);
  }, [invalidate]);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 6) onReady();
  });
  return null;
}

export interface FactorySceneProps {
  machines: MachineVisuals;
  edges: EdgeVisuals;
  plant: PlantVisual;
  /** Called once when the scene has rendered its first frames. */
  onReady?: () => void;
  className?: string;
}

export default function FactoryScene({ machines, edges, plant, onReady, className }: FactorySceneProps) {
  const reduced = useReducedMotion();
  const machinesRef = useRef(machines);
  machinesRef.current = machines;
  const edgesRef = useRef(edges);
  edgesRef.current = edges;
  const plantRef = useRef(plant);
  plantRef.current = plant;
  const beltRef = useRef<BeltMotion>({ speed: 0, travel: 0 });
  const motionRef = useRef<MachineMotion>(initMotion(machines));
  const emitters = useMemo(() => [conveyorEmitter(), fillerEmitter(), prepEmitter(), finishEmitter(), failureEmitter()], []);
  const [ready, setReady] = useState(false);
  const [canvasHex] = useState(() => tokenHex('canvas'));
  const [showFps] = useState(fpsEnabled);
  const fpsRef = useRef<HTMLPreElement>(null);

  return (
    <div data-scene data-scene-ready={ready || undefined} className={`relative isolate h-full w-full overflow-hidden ${className ?? ''}`}>
      <Canvas
        shadows="percentage"
        dpr={[1, 1.75]}
        frameloop={desiredFrameloop(reduced)}
        camera={{ fov: 38, near: 0.1, far: 160, position: [0, 14, 24] }}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ gl }) => {
          gl.toneMapping = NeutralToneMapping;
        }}
        aria-label="3D view of the bottling plant"
        role="img"
      >
        <fog attach="fog" args={[canvasHex, 30, 80]} />
        {showFps && <FpsProbe target={fpsRef} />}
        <FrameloopManager reduced={reduced} machines={machines} edges={edges} />
        {!ready && (
          <ReadySignal
            onReady={() => {
              setReady(true);
              onReady?.();
            }}
          />
        )}
        <MotionDriver machines={machinesRef} motion={motionRef} reduced={reduced} />
        <Lights />
        <Base />
        {MACHINE_IDS.map((id) => (
          <Machine key={id} id={id} machines={machinesRef} edges={edgesRef} plant={plantRef} motion={motionRef} reduced={reduced} />
        ))}
        <XrayLayer machines={machinesRef} edges={edgesRef} motion={motionRef} reduced={reduced} />
        <Pucks machines={machinesRef} reduced={reduced} />
        <Pipes />
        <Conveyor machines={machinesRef} belt={beltRef} reduced={reduced} />
        <ProcessSystem machines={machinesRef} edges={edgesRef} plant={plantRef} belt={beltRef} motion={motionRef} emitters={emitters} reduced={reduced} />
        <Labels machines={machines} />
        <CameraRig reduced={reduced} />
        {!reduced && <FollowCamera />}
      </Canvas>
      <SceneControls reduced={reduced} className="absolute right-3 top-3 z-30 max-sm:left-3 max-sm:justify-end" />
      <Minimap machines={machines} className="absolute bottom-3 left-3 z-30 w-28 sm:w-52" />
      {showFps && <FpsOverlay target={fpsRef} />}
    </div>
  );
}
