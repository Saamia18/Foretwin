import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Fog, Vector3 } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { dampFactor } from './fly';
import { SLAB, presetFor } from './layout';
import { publishCamera, useSceneStore } from './sceneStore';

const FLY_K = 4.5;

/**
 * OrbitControls with damping and limits, plus a damped fly to named presets.
 * Any user drag cancels a fly. Reduced motion jumps instead of flying.
 */
export function CameraRig({ reduced }: { reduced: boolean }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const scene = useThree((s) => s.scene);
  const controls = useRef<OrbitControlsImpl>(null);
  const goal = useRef<{ pos: Vector3; target: Vector3 } | null>(null);
  const userMoved = useRef(false);
  const lastPublish = useRef(-1);
  const view = useSceneStore((s) => s.view);
  const flyId = useSceneStore((s) => s.flyId);
  const instant = useSceneStore((s) => s.instant);
  const aspect = size.width / Math.max(1, size.height);

  const jumpOrFly = (jump: boolean) => {
    const c = controls.current;
    if (!c) return;
    const p = presetFor(view, aspect);
    const pos = new Vector3(...p.position);
    const target = new Vector3(...p.target);
    if (jump) {
      camera.position.copy(pos);
      c.target.copy(target);
      c.update();
      goal.current = null;
    } else {
      goal.current = { pos, target };
    }
    invalidate();
  };

  // Fly (or jump) whenever a view is requested.
  useEffect(() => {
    userMoved.current = false;
    jumpOrFly(instant || reduced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyId, view]);

  // Re-fit to the new aspect after a resize, unless the user has moved the camera.
  useEffect(() => {
    if (!userMoved.current) jumpOrFly(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aspect]);

  useFrame((state, dt) => {
    const c = controls.current;
    if (!c) return;
    const g = goal.current;
    if (g) {
      const f = dampFactor(FLY_K, Math.min(dt, 0.1));
      camera.position.lerp(g.pos, f);
      c.target.lerp(g.target, f);
      if (camera.position.distanceTo(g.pos) < 0.01 && c.target.distanceTo(g.target) < 0.01) {
        camera.position.copy(g.pos);
        c.target.copy(g.target);
        goal.current = null;
      }
      c.update();
      invalidate();
    }
    // Fog scales with viewing distance, so far edges soften the same amount in every view.
    if (scene.fog instanceof Fog) {
      const d = camera.position.distanceTo(c.target);
      scene.fog.near = d * 1.05;
      scene.fog.far = d * 3.2;
    }
    // Keep panning on the table.
    const t = c.target;
    t.x = Math.min(SLAB.w / 2, Math.max(-SLAB.w / 2, t.x));
    t.z = Math.min(SLAB.d / 2, Math.max(-SLAB.d / 2, t.z));
    t.y = Math.min(2, Math.max(0, t.y));

    // Minimap marker: where the camera looks and which way, about 10 times a second.
    if (state.clock.elapsedTime - lastPublish.current > 0.1) {
      lastPublish.current = state.clock.elapsedTime;
      publishCamera({ x: t.x, z: t.z, yaw: Math.atan2(t.x - camera.position.x, -(t.z - camera.position.z)) });
    }
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={2.5}
      maxDistance={60}
      minPolarAngle={0}
      maxPolarAngle={1.3}
      onStart={() => {
        goal.current = null;
        userMoved.current = true;
      }}
    />
  );
}
