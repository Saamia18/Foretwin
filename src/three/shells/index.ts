/** Shell builder per machine type. Shells are built once per type and shared (geometry is never rebuilt). */
import type { MachineType } from '../../sim/types';
import { buildCapper } from './capper';
import { buildChiller } from './chiller';
import { buildCompressor } from './compressor';
import { buildConveyorDrive } from './conveyorDrive';
import { buildFiller } from './filler';
import { buildLabeller } from './labeller';
import { buildMixer } from './mixer';
import { buildPacker } from './packer';
import { buildPump } from './pump';
import type { Shell } from './types';

export const SHELL_BUILDERS: Record<MachineType, () => Shell> = {
  mixer: buildMixer,
  pump: buildPump,
  chiller: buildChiller,
  filler: buildFiller,
  capper: buildCapper,
  labeller: buildLabeller,
  packer: buildPacker,
  conveyor: buildConveyorDrive,
  compressor: buildCompressor,
};

const cache = new Map<MachineType, Shell>();

export function shellFor(type: MachineType): Shell {
  let s = cache.get(type);
  if (!s) {
    s = SHELL_BUILDERS[type]();
    cache.set(type, s);
  }
  return s;
}

export type { MatKey, Shell } from './types';
