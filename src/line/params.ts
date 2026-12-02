import {faceSegs, flatten} from '../geometry.ts';
import type {Base} from '../params.ts';
import {RANGES, normalizeWithRanges} from '../params.ts';
import type {ParameterRanges} from '../params.ts';
import {eyeOutsideFace, lineEyes} from './eyes.ts';

/** The line-art ranges: the public RANGES with only the line-narrowed entries overridden (ADR 0004 D3/D5). L1b narrows nothing (the 4096-combo sweep passes), so this is a plain alias; a spread here would trip the tree-shaking check. */
export const LINE_RANGES: ParameterRanges = RANGES;

/** The L1 expressions the line renderer draws. */
export const LINE_EXPRS = ['neutral', 'smile', 'laugh', 'surprise'] as const;

/** How far the worst drawn line-eye point over the 4 expressions sticks out past the face (<= 0 fits). The same per-point check the validator uses, including the lash flick. */
const eyeOverflow = (c: Base): number => {
  const poly = flatten(faceSegs(c.head));
  let over = -Infinity;
  for (const expression of LINE_EXPRS) {
    for (const pts of lineEyes(c, expression).points) {
      const v = eyeOutsideFace(poly, pts);
      if (v) over = Math.max(over, v.far - v.limit);
    }
  }
  return over;
};

/**
 * The line-art normalize (ADR 0004 D3/D4): the public clamp, snap and dependent constraints under LINE_RANGES,
 * then eyes.gap, then eyes.w, then eyes.y (upwards, so mouth.y >= eyes.y + 28 still holds), then eyes.h,
 * are lowered until every drawn line-eye point over the 4 expressions fits in the face. The eye height is
 * the person's feature, so the position moves before the height is cut (pr30-round2 m1).
 */
export function lineNormalize<T extends Base>(ch: T): T {
  const c = normalizeWithRanges(ch, LINE_RANGES);
  const [, , gapSt] = LINE_RANGES['eyes.gap'];
  const [, , wSt] = LINE_RANGES['eyes.w'];
  const [, , hSt] = LINE_RANGES['eyes.h'];
  const [, , ySt] = LINE_RANGES['eyes.y'];
  for (let guard = 0; guard < 100 && eyeOverflow(c) > 0; guard++) {
    if (c.eyes.gap > LINE_RANGES['eyes.gap'][0]) c.eyes.gap = Math.round((c.eyes.gap - gapSt) * 1e6) / 1e6;
    else if (c.eyes.w > LINE_RANGES['eyes.w'][0]) c.eyes.w = Math.round((c.eyes.w - wSt) * 1e6) / 1e6;
    else if (c.eyes.y > LINE_RANGES['eyes.y'][0]) c.eyes.y = Math.round((c.eyes.y - ySt) * 1e6) / 1e6;
    else if (c.eyes.h > LINE_RANGES['eyes.h'][0]) c.eyes.h = Math.round((c.eyes.h - hSt) * 1e6) / 1e6;
    else break;
  }
  return c;
}
