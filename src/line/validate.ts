import type {Character} from '../params.ts';
import {validate} from '../validate.ts';
import type {Violation} from '../validate.ts';
import {lineFragment} from './fragment.ts';

/** The line-art top check: the declared top must stay at or below the stage limit (y >= 23). */
export function lineTopViolations(top: number): Violation[] {
  return top < 23 ? [{group: 'head', code: 'line-top', message: `the line-art top (${top}) is above the stage limit; keep the hair top at y >= 23`}] : [];
}

/** The line-art check (ADR 0004 D4): ignore undrawn colored-part geometry (L1a draws no eyes/brows/mouth and only provisional hair), keeping range/strands for every group; L1b replaces this with the line-part checks. */
export function lineValidate(ch: Character, expressions: readonly string[] = ['neutral', 'smile', 'laugh', 'surprise']): Violation[] {
  const out = validate(ch, expressions).filter(v => v.code === 'range' || v.code === 'strands' || v.group === 'head' || v.group === 'palette');
  const {top} = lineFragment(ch, expressions[0] ?? 'neutral');
  out.push(...lineTopViolations(top));
  return out;
}
