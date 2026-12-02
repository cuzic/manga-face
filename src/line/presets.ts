import type {Preset} from '../presets.ts';

/** Line-art-only eye deltas over the public PRESETS (ADR 0004 D4): smile lowers the pupils; the lower lid is already raised by the public `squint`. */
export const LINE_EYE_OVERRIDES: Record<string, Partial<Preset['eye']>> = {
  smile: {lookY: 3},
};
