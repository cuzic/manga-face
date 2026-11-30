import type {Character} from '../params.ts';
import {validate} from '../validate.ts';
import type {Violation} from '../validate.ts';
import {lineFragment} from './fragment.ts';

/** The line-art check (ADR 0004 D4): the public `validate` without the hair group (the L1a hair is provisional; L2 replaces it with the line-hair check), plus the line-art top. Non-hair range violations are reported as-is. */
export function lineValidate(ch: Character, expressions: readonly string[] = ['neutral', 'smile', 'laugh', 'surprise']): Violation[] {
  const out = validate(ch, expressions).filter(v => v.group !== 'hair');
  const {top} = lineFragment(ch, expressions[0] ?? 'neutral');
  if (top < 23) out.push({group: 'head', code: 'line-top', message: `the line-art top (${top}) is above the stage limit; keep the hair top at y >= 23`});
  return out;
}
