/**
 * Glides the camera along followTargets() (Catmull-Rom) while the scene store says "following".
 * Orbit controls are paused during the glide; at the end it hands back to the line view.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CatmullRomCurve3, Vector3 } from 'three';
import { FOLLOW_OFFSET, FOLLOW_SECONDS, followTargets } from './followPath';
import { useSceneStore } from './sceneStore';

type Controls = { enabled: boolean; target: Vector3; update: () => void };

export function FollowCamera() {
  const following = useSceneStore((s) => s.following);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const curve = useMemo(() => new CatmullRomCurve3(followTargets().map((p) => new Vector3(...p)), false, 'centripetal'), []);
  const elapsed = useRef(0);
  const tmp = useMemo(() => ({ target: new Vector3(), pos: new Vector3(), offset: new Vector3(...FOLLOW_OFFSET) }), []);

  useEffect(() => {
    elapsed.current = 0;
    if (controls) controls.enabled = !following;
  }, [following, controls]);

  useFrame((_, dt) => {
    if (!following) return;
    elapsed.current += Math.min(dt, 0.1);
    const u = Math.min(1, elapsed.current / FOLLOW_SECONDS);
    const eased = u * u * (3 - 2 * u);
    curve.getPointAt(eased, tmp.target);
    tmp.pos.copy(tmp.target).add(tmp.offset);
    camera.position.lerp(tmp.pos, 0.12);
    camera.lookAt(tmp.target);
    if (controls) controls.target.copy(tmp.target);
    if (u >= 1) useSceneStore.getState().stopFollow();
  });
  return null;
}
