/** Developer overlay, shown only with ?fps: frame rate, frame time, draw calls (all passes), triangles. */
import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

/** Inside the Canvas: measures and writes into the DOM node owned by the overlay. */
export function FpsProbe({ target }: { target: RefObject<HTMLPreElement> }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const ema = useRef(16.7);
  const last = useRef(0);
  const sample = useRef({ calls: 0, tris: 0 });

  // Measure each main-camera render on its own (shadow passes run inside it and are included),
  // so extra renders in the same frame never double the count.
  useEffect(() => {
    const original = gl.render.bind(gl);
    gl.render = (scene, cam) => {
      gl.info.autoReset = true; // counters then hold exactly this render, shadow passes included
      original(scene, cam);
      if (cam === camera) sample.current = { calls: gl.info.render.calls, tris: gl.info.render.triangles };
    };
    return () => {
      gl.render = original;
    };
  }, [gl, camera]);

  useFrame((state, dt) => {
    ema.current += (Math.min(dt, 0.25) * 1000 - ema.current) * 0.08;
    const t = state.clock.elapsedTime;
    if (t - last.current < 0.25 || !target.current) return;
    last.current = t;
    const { calls, tris } = sample.current;
    target.current.dataset.calls = String(calls);
    target.current.textContent = `${(1000 / ema.current).toFixed(0)} fps  ${ema.current.toFixed(1)} ms
${calls} draw calls
${(tris / 1000).toFixed(1)}k tris`;
  });
  return null;
}

export function FpsOverlay({ target }: { target: RefObject<HTMLPreElement> }) {
  return (
    <pre
      ref={target}
      data-fps
      className="pointer-events-none absolute left-3 top-3 z-30 rounded-lg bg-ink/80 px-2 py-1 font-mono text-xs leading-4 text-panel"
    />
  );
}
