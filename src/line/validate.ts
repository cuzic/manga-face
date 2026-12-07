import {CX, CY, faceSegs, flatten, n} from '../geometry.ts';
import type {Pt} from '../geometry.ts';
import type {Character} from '../params.ts';
import {PRESETS} from '../presets.ts';
import {validateWithRanges} from '../validate.ts';
import type {Violation} from '../validate.ts';
import {lineBrows} from './brows.ts';
import {eyeOutsideFace, eyesTouch, lineEyes} from './eyes.ts';
import {blushBase, blushIntoMouth, blushOutsideFace, blushPoints, blushSegs, lineMouth, mouthOutsideFace} from './mouth.ts';
import type {TaperReport} from './taper.ts';
import {lineNormalize} from './params.ts';
import {LINE_RANGES} from './params.ts';
import {lineFragment} from './fragment.ts';

/** The line-art top check: the declared top must stay at or below the stage limit (y >= 23). */
export function lineTopViolations(top: number): Violation[] {
  return top < 23 ? [{group: 'head', code: 'line-top', message: `the line-art top (${top}) is above the stage limit; keep the hair top at y >= 23`}] : [];
}

/** The line-art eye checks on the supplied geometry (no normalization; the caller normalizes): same codes and message shapes as the public eye checks, on the drawn line-eye points (the flick included) and the eye boxes. */
export function lineEyeViolations(ch: Character, expressions: readonly string[]): Violation[] {
  const out: Violation[] = [];
  const face = flatten(faceSegs(ch.head));
  for (const expression of expressions) {
    const eyes = lineEyes(ch, expression);
    const [left, right] = eyes.boxes;
    for (const pts of eyes.points) {
      const v = eyeOutsideFace(face, pts);
      if (v) {
        out.push({group: 'eyes', code: 'eye-outside-face', expression, message: `${expression}: an eye leaves the face (y=${n(v.y)}: ${n(v.far)} > ${n(v.limit)})`});
      }
    }
    if (eyesTouch(left, right)) {
      out.push({group: 'eyes', code: 'eyes-touch', expression, message: `${expression}: the eyes touch at the centre`});
    }
  }
  return out;
}

/** The line-art brow checks on the supplied geometry (no normalization; the caller normalizes): same codes and message shapes as the public brow checks, on the drawn brow boxes against the same side's line-eye box (the flick included, ADR 0004 D3). */
export function lineBrowViolations(ch: Character, expressions: readonly string[]): Violation[] {
  const out: Violation[] = [];
  for (const expression of expressions) {
    const brows = lineBrows(ch, expression).boxes;
    const eyes = lineEyes(ch, expression).boxes;
    brows.forEach((brow, i) => {
      const eyeTop = (eyes[i]?.top ?? 0) + 1;
      if (brow.bottom > eyeTop) {
        out.push({group: 'brows', code: 'brow-into-eye', expression, message: `${expression}: a brow reaches into its eye (${n(brow.bottom)} > ${n(eyeTop)})`});
      }
      if (brow.top < CY - 100) {
        out.push({group: 'brows', code: 'brow-outside-head', expression, message: `${expression}: a brow leaves the head`});
      }
    });
  }
  return out;
}

/** The line-art mouth checks on the supplied geometry (no normalization; the caller normalizes): same codes and message shapes as the public mouth checks, on the drawn mouth points (mouth-outside-face) and box (the rest). */
export function lineMouthViolations(ch: Character, expressions: readonly string[]): Violation[] {
  const out: Violation[] = [];
  const face = flatten(faceSegs(ch.head));
  const eyeY = CY + ch.eyes.y;
  for (const expression of expressions) {
    const pr = PRESETS[expression];
    if (!pr) throw new Error(`unknown expression ${expression}`);
    const mouth = lineMouth(pr.mouth, ch.mouth.w, CY + ch.mouth.y, 'mo');
    const v = mouthOutsideFace(face, mouth);
    if (v) {
      out.push({group: 'mouth', code: 'mouth-outside-face', expression, message: v.outside
        ? `${expression}: the mouth leaves the face (x=${n(v.x)} y=${n(v.y)}: outside, ${n(v.dist)} from the outline)`
        : `${expression}: the mouth ink touches the face outline (x=${n(v.x)} y=${n(v.y)}: ${n(v.dist)} < ${n(v.limit)})`});
    }
    if (mouth.bottom > CY + ch.head.chin - 4) {
      out.push({group: 'mouth', code: 'mouth-reaches-chin', expression, message: `${expression}: the mouth reaches the chin`});
    }
    if (!(mouth.left <= CX && CX <= mouth.right)) {
      out.push({group: 'mouth', code: 'mouth-anchor', expression, message: `${expression}: the mouth anchor x is outside the mouth`});
    }
    if (mouth.top < eyeY + 20) {
      out.push({group: 'mouth', code: 'mouth-near-eyes', expression, message: `${expression}: the mouth is too close to the eyes`});
    }
  }
  return out;
}

/** The line-art blush check on one expression's drawn slash ends (pr32-round1 M2): at most one `blush-outside-face` (`group: 'head'`), in the public message shape. */
export function blushViolations(face: Pt[], points: Pt[], expression: string): Violation[] {
  const v = blushOutsideFace(face, points);
  return v ? [{group: 'head', code: 'blush-outside-face', expression, message: v.outside
    ? `${expression}: a cheek slash leaves the face (x=${n(v.x)} y=${n(v.y)}: outside, ${n(v.dist)} from the outline)`
    : `${expression}: a cheek slash touches the face outline (x=${n(v.x)} y=${n(v.y)}: ${n(v.dist)} < ${n(v.limit)})`}] : [];
}

/** The line-art blush checks on the supplied geometry (no normalization; the caller normalizes): the drawn slash ends against the face, on the expressions that draw them. */
export function lineBlushViolations(ch: Character, expressions: readonly string[]): Violation[] {
  const out: Violation[] = [];
  const face = flatten(faceSegs(ch.head));
  const points = blushPoints(blushBase(ch.head.cheek, face));
  for (const expression of expressions) {
    const pr = PRESETS[expression];
    if (!pr) throw new Error(`unknown expression ${expression}`);
    if (pr.blush) out.push(...blushViolations(face, points, expression));
  }
  return out;
}

/** The line-art blush-into-mouth check on one expression's drawn mouth (pr32-round2 M2): at most one `blush-into-mouth` (`group: 'mouth'`), in the public message shape. */
export function blushMouthViolations(segs: Array<readonly [Pt, Pt]>, mouth: {points: Pt[]; tapers: TaperReport[]}, expression: string): Violation[] {
  const v = blushIntoMouth(segs, mouth);
  return v ? [{group: 'mouth', code: 'blush-into-mouth', expression,
    message: `${expression}: a cheek slash touches the mouth (slash ${v.slash}: ${n(v.dist)} < ${n(v.limit)})`}] : [];
}

/** The line-art blush/mouth checks on the supplied geometry (no normalization; the caller normalizes): the drawn slash segments against the drawn mouth, on the expressions that draw them. */
export function lineBlushMouthViolations(ch: Character, expressions: readonly string[]): Violation[] {
  const out: Violation[] = [];
  const face = flatten(faceSegs(ch.head));
  const segs = blushSegs(blushBase(ch.head.cheek, face));
  for (const expression of expressions) {
    const pr = PRESETS[expression];
    if (!pr) throw new Error(`unknown expression ${expression}`);
    if (pr.blush) out.push(...blushMouthViolations(segs, lineMouth(pr.mouth, ch.mouth.w, CY + ch.mouth.y, 'mo'), expression));
  }
  return out;
}

/** The line-art check (ADR 0004 D4): the public ranges/strands/head/palette under LINE_RANGES, the line-eye, line-brow, line-mouth, line-blush/mouth and line-blush checks, and the top check. */
export function lineValidate(ch: Character, expressions: readonly string[] = ['neutral', 'smile', 'laugh', 'surprise']): Violation[] {
  const out = validateWithRanges(ch, LINE_RANGES, expressions).filter(v => v.code === 'range' || v.code === 'strands' || v.group === 'head' || v.group === 'palette');
  const norm = lineNormalize(ch);
  out.push(...lineEyeViolations(norm, expressions));
  out.push(...lineBrowViolations(norm, expressions));
  out.push(...lineMouthViolations(norm, expressions));
  out.push(...lineBlushMouthViolations(norm, expressions));
  out.push(...lineBlushViolations(norm, expressions));
  const {top} = lineFragment(ch, expressions[0] ?? 'neutral');
  out.push(...lineTopViolations(top));
  return out;
}
