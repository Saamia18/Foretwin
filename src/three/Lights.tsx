import { ContactShadows } from '@react-three/drei';
import { SLAB } from './plantLayout';

/** One warm key light with soft 1024 shadows, a warm hemisphere fill, and a contact shadow under the slab. */
export function Lights() {
  return (
    <>
      <hemisphereLight args={['#FFF9F0', '#E4D6BA', 1.0]} />
      <directionalLight
        position={[6, 13, 8]}
        intensity={2.4}
        color="#FFF0DC"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.045}
      >
        <orthographicCamera attach="shadow-camera" args={[-12.5, 12.5, 7.5, -7.5, 1, 40]} />
      </directionalLight>
      <ContactShadows
        position={[0, -SLAB.h - 0.01, 0]}
        scale={[SLAB.w * 1.25, SLAB.d * 1.5]}
        far={1.6}
        blur={2.8}
        opacity={0.32}
        color="#6B5638"
        resolution={512}
        frames={1}
      />
    </>
  );
}
