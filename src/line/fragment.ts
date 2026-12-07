import {CX, CY} from '../geometry.ts';
import type {Character} from '../params.ts';
import {resolveEye} from '../eyes.ts';
import {PRESETS} from '../presets.ts';
import {bodySvg, earsSvg, faceSvg, neckSvg, tempHairSvg, tempHairTop} from './body.ts';
import {lineBrow} from './brows.ts';
import {lineEyes} from './eyes.ts';
import {lineBlush, lineMouth, lineNose} from './mouth.ts';
import {lineNormalize} from './params.ts';
import {LINE_EYE_OVERRIDES} from './presets.ts';
import type {TaperReport} from './taper.ts';

export interface LineFragment {fragment: string; top: number; tapers: TaperReport[]}
export interface LineFragmentOpts {
  /** false: leave out the eyes, brows, nose, mouth and blush; 'lines': only the line features (the nose, the mouth, and the closed `arc` eyes). The pixel tests compare with and without them. */
  features?: boolean | 'lines';
  /** draw the brows without their paper underlay (a structural negative control: L1 has no hair, so the pixel tests cannot see the underlay) */
  noBrowUnderlay?: boolean;
  /** override the face paper fill with another color (measurement-only: the pixel negative control swaps the face paper for a low-contrast color the features fail against) */
  controlFaceFill?: string;
}
/** One expression of one character as line art (L1c: face, ears, neck, body, temporary hair, brow paper underlays, eyes, brows, nose, mouth and cheek slashes; the expression changes the eyes, brows, mouth and blush). Layers back to front; the underlays sit below the eyes (like the colored skin-side keyline), so they never erase eye ink. */
export function lineFragment(chIn: Character, expression: string, opts: LineFragmentOpts = {}): LineFragment {
  const ch = lineNormalize(chIn);
  const ears = earsSvg(ch.head);
  const eyes = lineEyes(ch, expression);
  const F = opts.features !== false, lines = opts.features === 'lines';
  const pr = PRESETS[expression];
  if (!pr) throw new Error(`unknown expression ${expression}`);
  const showEyes = F && (!lines || resolveEye(ch.eyes, {...pr.eye, ...LINE_EYE_OVERRIDES[expression]}).kind === 'arc');
  const showBrows = F && !lines;
  const eyeY = CY + ch.eyes.y, gap = ch.eyes.gap, mouthY = CY + ch.mouth.y;
  const bL = showBrows ? lineBrow(pr.brow, ch.brows.thick, -1, CX - gap, eyeY, ch.eyes.h, ch.brows.dy) : null;
  const bR = showBrows ? lineBrow(pr.brow, ch.brows.thick, 1, CX + gap, eyeY, ch.eyes.h, ch.brows.dy) : null;
  const mo = F ? lineMouth(pr.mouth, ch.mouth.w, mouthY, 'mo') : null;
  const underlays = bL && bR && !opts.noBrowUnderlay ? bL.underlay + bR.underlay : '';
  const browInks = bL && bR ? bL.svg + bR.svg : '';
  const inner = [tempHairSvg(), bodySvg(), neckSvg(), ears.svg, faceSvg(ch.head, opts.controlFaceFill), underlays, showEyes ? eyes.svg : '', browInks,
    F ? lineNose(ch.nose) : '', mo ? mo.svg : '', F && !lines && pr.blush ? lineBlush(ch.head) : ''].join('');
  const fragment = ch.mirror ? `<g transform="translate(300 0) scale(-1 1)">${inner}</g>` : inner;
  return {fragment, top: tempHairTop(), tapers: [...ears.tapers, ...(showEyes ? eyes.tapers : []),
    ...(bL && bR ? [bL.taper, bR.taper] : []), ...(mo ? mo.tapers : [])]};
}
