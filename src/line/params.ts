import {CX, CY, faceHalfWidth, faceSegs, flatten} from '../geometry.ts';
import type {Base} from '../params.ts';
import {RANGES, normalizeWithRanges} from '../params.ts';
import type {ParameterRanges} from '../params.ts';
import {PRESETS} from '../presets.ts';
import {lineBrows} from './brows.ts';
import {eyeOutsideFace, lineEyes} from './eyes.ts';
import {lineMouth} from './mouth.ts';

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

/** How far the worst brow bottom over the 4 expressions dips past its line-eye box top + 1 (<= 0 fits; the eye box includes the flick, like the validator). */
const browOverflow = (c: Base): number => {
  let over = -Infinity;
  for (const expression of LINE_EXPRS) {
    const brows = lineBrows(c, expression).boxes;
    const eyes = lineEyes(c, expression).boxes;
    for (let side = 0; side < 2; side++) {
      over = Math.max(over, (brows[side]?.bottom ?? 0) - ((eyes[side]?.top ?? 0) + 1));
    }
  }
  return over;
};

/** Whether any of the 4 expressions puts the drawn mouth box outside the face or onto the chin (the same two box checks the validator uses). */
const mouthBad = (c: Base): boolean => {
  const poly = flatten(faceSegs(c.head));
  const hwM = faceHalfWidth(poly, CY + c.mouth.y);
  for (const expression of LINE_EXPRS) {
    const mo = lineMouth(PRESETS[expression]?.mouth ?? {kind: 'flat'}, c.mouth.w, CY + c.mouth.y, 'mo');
    if (mo.left < CX - hwM + 6 || mo.right > CX + hwM - 6) return true;
    if (mo.bottom > CY + c.head.chin - 4) return true;
  }
  return false;
};

/**
 * The line-art normalize (ADR 0004 D3/D4): the public clamp, snap and dependent constraints under LINE_RANGES,
 * then eyes.gap, then eyes.w, then eyes.y (upwards, so mouth.y >= eyes.y + 28 still holds), then eyes.h,
 * are lowered until every drawn line-eye point over the 4 expressions fits in the face. The eye height is
 * the person's feature, so the position moves before the height is cut (pr30-round2 m1). Then brows.dy moves
 * the brows up until no brow reaches into its eye, and mouth.w narrows (then mouth.y moves up, where the face
 * is wider) until the mouth fits. Unlike the eyes, the mouth narrows before it moves: shrinking the width
 * usually fits without touching the mouth line, and moving up risks mouth-near-eyes, so the position is last.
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
  const [, , browDySt] = LINE_RANGES['brows.dy'];
  for (let guard = 0; guard < 60 && browOverflow(c) > 0; guard++) {
    if (c.brows.dy > LINE_RANGES['brows.dy'][0]) c.brows.dy = Math.round((c.brows.dy - browDySt) * 1e6) / 1e6;
    else break;
  }
  const [, , mouthWSt] = LINE_RANGES['mouth.w'];
  const [, , mouthYSt] = LINE_RANGES['mouth.y'];
  for (let guard = 0; guard < 100 && mouthBad(c); guard++) {
    if (c.mouth.w > LINE_RANGES['mouth.w'][0]) c.mouth.w = Math.round((c.mouth.w - mouthWSt) * 1e6) / 1e6;
    else if (c.mouth.y > Math.max(LINE_RANGES['mouth.y'][0], c.eyes.y + 28)) c.mouth.y = Math.round((c.mouth.y - mouthYSt) * 1e6) / 1e6;
    else break;
  }
  return c;
}
