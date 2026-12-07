/**
 * The tabletop factory diorama. Procedural geometry only. Lazy-loaded by the Twin page.
 * `machines` is copied into a ref and read every frame, so prop updates never rebuild geometry.
 */
import { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { NeutralToneMapping } from 'three';
import { Base } from './Base';
import { CameraRig } from './CameraRig';
import { FpsOverlay, FpsProbe } from './FpsOverlay';
import { Labels } from './Labels';
import { Minimap } from './Minimap';
import { fpsEnabled } from './params';
import { SceneControls } from './SceneControls';
import { FrameloopManager, desiredFrameloop, useReducedMotion } from './hooks';
import { Lights } from './Lights';
import { Conveyor } from './Conveyor';
import { Compressor } from './machines/Compressor';
import { Gearbox } from './machines/Gearbox';
import { Motor } from './machines/Motor';
import { Pump } from './machines/Pump';
import { tokenHex } from './palette';
import type { MachineVisuals } from './types';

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
  className?: string;
}

export default function FactoryScene({ machines, className }: FactorySceneProps) {
  const reduced = useReducedMotion();
  const machinesRef = useRef(machines);
  machinesRef.current = machines;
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
        camera={{ fov: 38, near: 0.1, far: 120, position: [0, 9, 16] }}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ gl }) => {
          gl.toneMapping = NeutralToneMapping;
        }}
        aria-label="3D view of the factory line"
        role="img"
      >
        <fog attach="fog" args={[canvasHex, 26, 60]} />
        {showFps && <FpsProbe target={fpsRef} />}
        <FrameloopManager reduced={reduced} machines={machines} />
        {!ready && <ReadySignal onReady={() => setReady(true)} />}
        <Lights />
        <Base />
        <Compressor machines={machinesRef} reduced={reduced} />
        <Pump machines={machinesRef} reduced={reduced} />
        <Motor machines={machinesRef} reduced={reduced} />
        <Gearbox machines={machinesRef} reduced={reduced} />
        <Conveyor machines={machinesRef} reduced={reduced} />
        <Labels machines={machines} />
        <CameraRig reduced={reduced} />
      </Canvas>
      <SceneControls className="absolute bottom-3 right-3 z-30 sm:bottom-auto sm:top-3" />
      <Minimap machines={machines} className="absolute bottom-3 left-3 z-30 w-28 sm:w-52" />
      {showFps && <FpsOverlay target={fpsRef} />}
    </div>
  );
}
