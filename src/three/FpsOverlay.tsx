/** Developer overlay, shown only with ?fps: frame rate, frame time, draw calls (all passes), triangles. */
import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

/** Inside the Canvas: measures and writes into the DOM node owned by the overlay. */
export function FpsProbe({ target }: { target: RefObject<HTMLPreElement> }) {
  const gl = useThree((s) => s.gl);
  const ema = useRef(16.7);
  const last = useRef(0);

  useEffect(() => {
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl]);

  useFrame((state, dt) => {
    // Counters now hold the whole previous frame, including shadow and contact-shadow passes.
    const calls = gl.info.render.calls;
    const tris = gl.info.render.triangles;
    gl.info.reset();
    ema.current += (Math.min(dt, 0.25) * 1000 - ema.current) * 0.08;
    const t = state.clock.elapsedTime;
    if (t - last.current < 0.25 || !target.current) return;
    last.current = t;
    target.current.dataset.calls = String(calls);
    target.current.textContent = `${(1000 / ema.current).toFixed(0)} fps  ${ema.current.toFixed(1)} ms\n${calls} draw calls\n${(tris / 1000).toFixed(1)}k tris`;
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
