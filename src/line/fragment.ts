import type {Character} from '../params.ts';
import {bodySvg, earsSvg, faceSvg, neckSvg, tempHairSvg, tempHairTop} from './body.ts';
import {lineEyes} from './eyes.ts';
import {lineNormalize} from './params.ts';
import type {TaperReport} from './taper.ts';

export interface LineFragment {fragment: string; top: number; tapers: TaperReport[]}
/** One expression of one character as line art (L1b: face, ears, neck, body, temporary hair, and the eyes; the expression changes the eyes). Layers back to front; L1c appends the brows, nose and mouth after these. */
export function lineFragment(chIn: Character, expression: string, _opts = {}): LineFragment {
  const ch = lineNormalize(chIn);
  const ears = earsSvg(ch.head);
  const eyes = lineEyes(ch, expression);
  const inner = [tempHairSvg(), bodySvg(), neckSvg(), ears.svg, faceSvg(ch.head), eyes.svg].join('');
  const fragment = ch.mirror ? `<g transform="translate(300 0) scale(-1 1)">${inner}</g>` : inner;
  return {fragment, top: tempHairTop(), tapers: [...ears.tapers, ...eyes.tapers]};
}
