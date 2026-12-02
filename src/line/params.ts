import {CX, CY, faceHalfWidth, faceSegs, flatten} from '../geometry.ts';
import type {Base} from '../params.ts';
import {RANGES, normalizeWithRanges} from '../params.ts';
import type {ParameterRanges} from '../params.ts';
import {lineEyes} from './eyes.ts';

/** The line-art ranges: the public RANGES with only the line-narrowed entries overridden (ADR 0004 D3/D5). L1b narrows nothing (the 2048-combo sweep passes), so this is a plain alias; a spread here would trip the tree-shaking check. */
export const LINE_RANGES: ParameterRanges = RANGES;

/** The L1 expressions the line renderer draws. */
export const LINE_EXPRS = ['neutral', 'smile', 'laugh', 'surprise'] as const;

/** How far the widest line-eye box over the 4 expressions sticks out past the face (<= 0 fits). Includes the lash flick. */
const eyeOverflow = (c: Base): number => {
  const poly = flatten(faceSegs(c.head));
  const limit = faceHalfWidth(poly, CY + c.eyes.y) - 4;
  let over = -Infinity;
  for (const expression of LINE_EXPRS) {
    for (const eye of lineEyes(c, expression).boxes) {
      over = Math.max(over, Math.max(Math.abs(eye.right - CX), Math.abs(eye.left - CX)) - limit);
    }
  }
  return over;
};

/**
 * The line-art normalize (ADR 0004 D3/D4): the public clamp, snap and dependent constraints under LINE_RANGES,
 * then eyes.gap, then eyes.w, are lowered until the widest line-eye box over the 4 expressions fits in the face.
 */
export function lineNormalize<T extends Base>(ch: T): T {
  const c = normalizeWithRanges(ch, LINE_RANGES);
  const [, , gapSt] = LINE_RANGES['eyes.gap'];
  const [, , wSt] = LINE_RANGES['eyes.w'];
  for (let guard = 0; guard < 100 && eyeOverflow(c) > 0; guard++) {
    if (c.eyes.gap > LINE_RANGES['eyes.gap'][0]) c.eyes.gap = Math.round((c.eyes.gap - gapSt) * 1e6) / 1e6;
    else if (c.eyes.w > LINE_RANGES['eyes.w'][0]) c.eyes.w = Math.round((c.eyes.w - wSt) * 1e6) / 1e6;
    else break;
  }
  return c;
}
