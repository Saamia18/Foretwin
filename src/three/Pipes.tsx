/**
 * Process pipes from routes.ts: one merged mesh per process colour (product teal, chilled-water
 * pale blue, compressed-air sage). The shells draw the flanges at their ports. Static geometry.
 */
import { useMemo } from 'react';
import { mergeParts } from './geometry/merge';
import { clay, sharedMaterials } from './materials';
import { PROCESS } from './palette';
import { ROUTES, type RouteKind } from './routes';
import { pipe } from './shells/parts';

const RADIUS: Record<RouteKind, number> = { product: 0.045, chilled: 0.04, air: 0.024 };
let productPipe: ReturnType<typeof clay> | null = null;

function build(kind: RouteKind) {
  const r = RADIUS[kind];
  const parts = ROUTES.filter((x) => x.kind === kind).flatMap((x) => x.paths.map((path) => pipe(path, r, r * 3.2, 10)));
  return parts.length ? mergeParts(parts) : null;
}

export function Pipes() {
  const geo = useMemo(() => ({ product: build('product'), chilled: build('chilled'), air: build('air') }), []);
  productPipe ??= clay(PROCESS.product, 0.8);
  const m = sharedMaterials();
  const mat = { product: productPipe, chilled: m.chilled, air: m.air };
  return (
    <group name="pipes">
      {(Object.keys(geo) as RouteKind[]).map((k) => geo[k] && <mesh key={k} geometry={geo[k]!} material={mat[k]} castShadow receiveShadow />)}
    </group>
  );
}
