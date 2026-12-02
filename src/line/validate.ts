import {CX, CY, faceHalfWidth, faceSegs, flatten, n} from '../geometry.ts';
import type {Character} from '../params.ts';
import {validateWithRanges} from '../validate.ts';
import type {Violation} from '../validate.ts';
import {lineEyes} from './eyes.ts';
import {lineNormalize} from './params.ts';
import {LINE_RANGES} from './params.ts';
import {lineFragment} from './fragment.ts';

/** The line-art top check: the declared top must stay at or below the stage limit (y >= 23). */
export function lineTopViolations(top: number): Violation[] {
  return top < 23 ? [{group: 'head', code: 'line-top', message: `the line-art top (${top}) is above the stage limit; keep the hair top at y >= 23`}] : [];
}

/** The line-art eye checks on the supplied geometry (no normalization; the caller normalizes): same codes and message shapes as the public eye checks, on the line-eye boxes with the flick. */
export function lineEyeViolations(ch: Character, expressions: readonly string[]): Violation[] {
  const out: Violation[] = [];
  const face = flatten(faceSegs(ch.head));
  const eyeLimit = faceHalfWidth(face, CY + ch.eyes.y) - 4;
  for (const expression of expressions) {
    for (const eye of lineEyes(ch, expression).boxes) {
      const far = Math.max(Math.abs(eye.right - CX), Math.abs(eye.left - CX));
      const near = Math.min(Math.abs(eye.right - CX), Math.abs(eye.left - CX));
      if (far > eyeLimit) {
        out.push({group: 'eyes', code: 'eye-outside-face', expression, message: `${expression}: an eye leaves the face (${n(far)} > ${n(eyeLimit)})`});
      }
      if (near < 4) {
        out.push({group: 'eyes', code: 'eyes-touch', expression, message: `${expression}: the eyes touch at the centre`});
      }
    }
  }
  return out;
}

/** The line-art check (ADR 0004 D4): the public ranges/strands/head/palette under LINE_RANGES, the line-eye checks, and the top check. Brows (brow-into-eye) come with L1c. */
export function lineValidate(ch: Character, expressions: readonly string[] = ['neutral', 'smile', 'laugh', 'surprise']): Violation[] {
  const out = validateWithRanges(ch, LINE_RANGES, expressions).filter(v => v.code === 'range' || v.code === 'strands' || v.group === 'head' || v.group === 'palette');
  out.push(...lineEyeViolations(lineNormalize(ch), expressions));
  const {top} = lineFragment(ch, expressions[0] ?? 'neutral');
  out.push(...lineTopViolations(top));
  return out;
}
