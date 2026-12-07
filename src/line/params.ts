import {CY, faceSegs, flatten} from '../geometry.ts';
import type {Base} from '../params.ts';
import {normalizeWithRanges} from '../params.ts';
import type {ParameterRanges} from '../params.ts';
import {PRESETS} from '../presets.ts';
import {lineBrows} from './brows.ts';
import {eyeOutsideFace, lineEyes} from './eyes.ts';
import {blushBase, blushIntoMouth, blushSegs, lineMouth, mouthOutsideFace} from './mouth.ts';

/**
 * The line-art ranges: the public RANGES with the head.jaw low end raised to 0.65 (ADR 0004 D3/D5).
 * Below 0.65 the normal-direction blush check (pr32-round2 M1) still fires after lineNormalize: at 0.6,
 * 128/2048 feature combos break (cheek 96, chin 90, chinW 0: the hugging slashes miss the 5.6 clearance).
 * 0.65 is the 0.05-step minimum with 0 breaks in both sweeps.
 * A full literal, not a spread of RANGES: esbuild keeps a top-level spread as a possible side effect,
 * which would trip the tree-shaking check in test/purity.test.ts. test/line-validate.test.ts pins the drift.
 */
export const LINE_RANGES = {
  'head.cheek': [74, 96, 2], 'head.chin': [90, 98, 1], 'head.jaw': [0.65, 1, 0.05], 'head.chinW': [0, 16, 2],
  'eyes.w': [18, 28, 1], 'eyes.h': [13, 26, 1], 'eyes.tilt': [-8, 10, 1], 'eyes.iris': [0.6, 1.2, 0.05], 'eyes.y': [14, 28, 1], 'eyes.gap': [36, 48, 1], 'eyes.lidW': [4.5, 7.5, 0.5],
  'brows.thick': [4, 9, 0.5], 'brows.dy': [-20, 8, 1], 'mouth.w': [10, 48, 1], 'mouth.y': [58, 70, 1],
  'hair.strands': [1, 9, 1], 'hair.parting': [-1, 1, 0.25], 'hair.sideLen': [16, 40, 2],
} as const satisfies ParameterRanges;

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

/** Which mouth-fit problems any of the 4 expressions has (the same four checks the validator uses: outline clearance, onto the chin, too close to the eyes, into the cheek slashes). */
const mouthBad = (c: Base): {outside: boolean; chin: boolean; near: boolean; blush: boolean} => {
  const poly = flatten(faceSegs(c.head));
  const eyeY = CY + c.eyes.y;
  const segs = blushSegs(blushBase(c.head.cheek, poly));
  const bad = {outside: false, chin: false, near: false, blush: false};
  for (const expression of LINE_EXPRS) {
    const pr = PRESETS[expression];
    const mo = lineMouth(pr?.mouth ?? {kind: 'flat'}, c.mouth.w, CY + c.mouth.y, 'mo');
    if (mouthOutsideFace(poly, mo) !== null) bad.outside = true;
    if (mo.bottom > CY + c.head.chin - 4) bad.chin = true;
    if (mo.top < eyeY + 20) bad.near = true;
    if (pr?.blush && blushIntoMouth(segs, mo) !== null) bad.blush = true;
  }
  return bad;
};

/**
 * The line-art normalize (ADR 0004 D3/D4): the public clamp, snap and dependent constraints under LINE_RANGES,
 * then eyes.gap, then eyes.w, then eyes.y (upwards, so mouth.y >= eyes.y + 28 still holds), then eyes.h,
 * are lowered until every drawn line-eye point over the 4 expressions fits in the face. The eye height is
 * the person's feature, so the position moves before the height is cut (pr30-round2 m1). Then brows.dy moves
 * the brows up until no brow reaches into its eye, and mouth.w narrows (then mouth.y moves up, where the face
 * is wider, or down, away from the cheek slashes) until the mouth fits. Unlike the eyes, the mouth narrows
 * before it moves: shrinking the width usually fits without touching the mouth line, and moving up risks
 * mouth-near-eyes, so the position is last. mouth-near-eyes alone never moves the mouth up (that would worsen
 * it): it only narrows, then stops. A y step that would trade its own problem for the opposite one (up into
 * the slashes, down onto the chin or outline) is taken back, so the two y steps never walk back and forth.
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
  for (let guard = 0; guard < 100; guard++) {
    const bad = mouthBad(c);
    if (!bad.outside && !bad.chin && !bad.near && !bad.blush) break;
    if (c.mouth.w > LINE_RANGES['mouth.w'][0]) c.mouth.w = Math.round((c.mouth.w - mouthWSt) * 1e6) / 1e6;
    else if ((bad.outside || bad.chin) && !bad.blush && c.mouth.y > Math.max(LINE_RANGES['mouth.y'][0], c.eyes.y + 28)) {
      const prev = c.mouth.y;
      c.mouth.y = Math.round((c.mouth.y - mouthYSt) * 1e6) / 1e6;
      if (mouthBad(c).blush) { c.mouth.y = prev; break; }
    } else if (bad.blush && !bad.outside && !bad.chin && c.mouth.y < LINE_RANGES['mouth.y'][1]) {
      const prev = c.mouth.y;
      c.mouth.y = Math.round((c.mouth.y + mouthYSt) * 1e6) / 1e6;
      const now = mouthBad(c);
      if (now.chin || now.outside) { c.mouth.y = prev; break; }
    } else break;
  }
  return c;
}
