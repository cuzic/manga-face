import {normalize} from '../params.ts';
import type {Character} from '../params.ts';
import {PRESETS} from '../presets.ts';
import {bodySvg, earsSvg, faceSvg, neckSvg, tempHairSvg, tempHairTop} from './body.ts';
import type {TaperReport} from './taper.ts';

export interface LineFragment {fragment: string; top: number; tapers: TaperReport[]}
/** One expression of one character as line art (L1a: the expression changes nothing yet). Layers back to front; L1b appends the fringe, eyes, brows, nose and mouth after these. */
export function lineFragment(chIn: Character, expression: string, _opts = {}): LineFragment {
  const pr = PRESETS[expression];
  if (!pr) throw new Error(`unknown expression ${expression}`);
  const ch = normalize(chIn);
  const ears = earsSvg(ch.head);
  const inner = [tempHairSvg(), bodySvg(), neckSvg(), ears.svg, faceSvg(ch.head)].join('');
  const fragment = ch.mirror ? `<g transform="translate(300 0) scale(-1 1)">${inner}</g>` : inner;
  return {fragment, top: tempHairTop(), tapers: ears.tapers};
}
