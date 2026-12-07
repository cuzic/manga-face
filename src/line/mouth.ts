import {CX, CY, faceHalfWidth, faceSegs, flatten, n} from '../geometry.ts';
import type {Pt, Seg} from '../geometry.ts';
import type {Base} from '../params.ts';
import type {Preset} from '../presets.ts';
import {LINE_GRAY, LINE_INK} from './style.ts';
import {taper} from './taper.ts';
import type {TaperReport} from './taper.ts';

/** Half the closed-mouth outline width: the flattened curve points grow by this on every side. */
const OUTLINE_HALF = 1.8;

/** The short shadow line of a nose (ADR 0004 D2): the colored `noseSvg` shapes as a plain ink stroke (no paper underlay: paper face below). */
export function lineNose(nose: Base['nose']): string {
  if (nose === 'none') return '';
  const d = nose === 'dot' ? `M${CX - 3} ${CY + 44}q3 4 6 0` : `M${CX - 2} ${CY + 38}l-3 8l6 0`;
  return `<path d="${d}" fill="none" stroke="${LINE_INK}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** Points on the ellipse (two y-scanned halves, Math.sqrt only): `flatten` cannot read arc (`a`) segments, so the `o` mouth samples the same ellipse it draws. */
const ellipsePoints = (cx: number, cy: number, rx: number, ry: number): Pt[] => {
  const pts: Pt[] = [];
  const M = 24;
  for (let j = 0; j <= M; j++) {
    const y = cy - ry + 2 * ry * j / M;
    const dy = (y - cy) / ry;
    pts.push([cx + rx * Math.sqrt(Math.max(0, 1 - dy * dy)), y]);
  }
  for (let j = M; j >= 0; j--) {
    const y = cy - ry + 2 * ry * j / M;
    const dy = (y - cy) / ry;
    pts.push([cx - rx * Math.sqrt(Math.max(0, 1 - dy * dy)), y]);
  }
  return pts;
};

const closedBox = (pts: Pt[]): {top: number; bottom: number; left: number; right: number} => {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return {top: Math.min(...ys) - OUTLINE_HALF, bottom: Math.max(...ys) + OUTLINE_HALF,
    left: Math.min(...xs) - OUTLINE_HALF, right: Math.max(...xs) + OUTLINE_HALF};
};

/** One line-art mouth (ADR 0004 D2/D4): the colored `mouthSvg` curves, redrawn in ink (the open mouth keeps its gray tongue, clipped). The box and `points` come from the drawn curves (taper outlines, or flattened curves grown by half the outline); the clipped tongue adds nothing. */
export function lineMouth(m: Preset['mouth'], baseW: number, y: number, id: string): {svg: string; tapers: TaperReport[]; top: number; bottom: number; left: number; right: number; points: Pt[]} {
  const w = baseW * (m.wMul ?? 1), dp = m.depth ?? 1, h = w / 2, x = CX + (m.shift ?? 0);
  if (m.kind === 'flat' || m.kind === 'smile') {
    const center: Seg[] = m.kind === 'flat'
      ? [['M', [x - h, y]], ['Q', [x, y + 3 * dp], [x + h, y - (m.shift ? 3 : 0)]]]
      : [['M', [x - h, y - 3]], ['Q', [x, y + 8 * dp], [x + h, y - 3]]];
    const fill = taper(center, {max: 3.6, tip: 1.2, rampIn: 0.2, rampOut: 0.2});
    const xs = fill.points.map(p => p[0]), ys = fill.points.map(p => p[1]);
    return {svg: `<path d="${fill.d}" fill="${LINE_INK}"/>`, tapers: [{part: 'mouth', widths: fill.widths}],
      top: Math.min(...ys), bottom: Math.max(...ys), left: Math.min(...xs), right: Math.max(...xs), points: fill.points};
  }
  if (m.kind === 'open') {
    const dd = `M${n(x - h)} ${n(y - 6)}Q${n(x)} ${n(y - 2)} ${n(x + h)} ${n(y - 6)}Q${n(x + h * 0.7)} ${n(y + 24)} ${n(x)} ${n(y + 24)}Q${n(x - h * 0.7)} ${n(y + 24)} ${n(x - h)} ${n(y - 6)}Z`;
    const segs: Seg[] = [['M', [x - h, y - 6]], ['Q', [x, y - 2], [x + h, y - 6]],
      ['Q', [x + h * 0.7, y + 24], [x, y + 24]], ['Q', [x - h * 0.7, y + 24], [x - h, y - 6]], ['Z']];
    const points = flatten(segs);
    return {svg: `<clipPath id="${id}"><path d="${dd}"/></clipPath><path d="${dd}" fill="${LINE_INK}"/>`
      + `<g clip-path="url(#${id})"><ellipse cx="${n(x)}" cy="${n(y + 23)}" rx="${n(h * 0.6)}" ry="9" fill="${LINE_GRAY}"/></g>`
      + `<path d="${dd}" fill="none" stroke="${LINE_INK}" stroke-width="3.6" stroke-linejoin="round"/>`,
      tapers: [], ...closedBox(points), points};
  }
  if (m.kind === 'o') {
    const rx = h * 0.85, ry = h * 1.15;
    const d = `M${n(x - rx)} ${n(y + 4)}a${n(rx)} ${n(ry)} 0 1 0 ${n(rx * 2)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-rx * 2)} 0Z`;
    const points = ellipsePoints(x, y + 4, rx, ry);
    return {svg: `<path d="${d}" fill="${LINE_INK}" stroke="${LINE_INK}" stroke-width="3.6" stroke-linejoin="round"/>`,
      tapers: [], ...closedBox(points), points};
  }
  throw new Error(`lineMouth: ${m.kind} mouths are drawn at L3; L1c draws flat, smile, open and o mouths only`);
}

/**
 * The line-art mouth-outside-face check on one mouth's drawn points (pr32-round1 B1): every
 * point must fit in `faceHalfWidth - 4` at its own height, like `eyeOutsideFace` for the eyes.
 * Taper mouths (flat, smile) check the taper outline points as drawn; closed mouths (open, o)
 * grow each flattened point by half the outline (1.8) outward. A y outside the face outline's
 * vertical span reads half width 0, so it always fails. Returns the worst point's y with its
 * values, or null when every point fits.
 */
export function mouthOutsideFace(face: Pt[], mouth: {points: Pt[]; tapers: TaperReport[]}): {y: number; far: number; limit: number} | null {
  const extra = mouth.tapers.length > 0 ? 0 : OUTLINE_HALF;
  let worst: {y: number; far: number; limit: number} | null = null;
  for (const [x, y] of mouth.points) {
    const far = Math.abs(x - CX) + extra;
    const limit = faceHalfWidth(face, y) - 4;
    if (far > limit && (!worst || far - limit > worst.far - worst.limit)) worst = {y, far, limit};
  }
  return worst;
}

/**
 * The cheek-slash base (pr32-round1 M2): the colored offset `W - 34`, pulled in on narrow faces so the
 * outermost slash end (base + 12, plus the 1.5 round cap) stays at `hw - 4.5`, inside the `hw - 4` check.
 */
export function blushBase(cheek: number, face: Pt[]): number {
  return Math.min(cheek - 34, faceHalfWidth(face, CY + 54) - 18);
}

/** The 12 drawn endpoints of the 6 cheek slashes for one base (each slash runs 6 right and 10 up from its lower end). The drawing and the check share these points, so the two never diverge. */
export function blushPoints(base: number): Pt[] {
  const pts: Pt[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x0 = CX + s * base + i * 7 - 8;
    pts.push([x0, CY + 54], [x0 + 6, CY + 44]);
  }
  return pts;
}

/**
 * The line-art blush-outside-face check on the slash endpoints (pr32-round1 M2): every end, grown by
 * the 1.5 cap circle, must fit in `faceHalfWidth - 4` at its own height (the B1 per-point form).
 * Returns the worst end's y with its values, or null when every end fits.
 */
export function blushOutsideFace(face: Pt[], points: Pt[]): {y: number; far: number; limit: number} | null {
  let worst: {y: number; far: number; limit: number} | null = null;
  for (const [x, y] of points) {
    const far = Math.abs(x - CX) + 1.5;
    const limit = faceHalfWidth(face, y) - 4;
    if (far > limit && (!worst || far - limit > worst.far - worst.limit)) worst = {y, far, limit};
  }
  return worst;
}

/** The cheek slashes (ADR 0004 D4): the colored offsets, redrawn as short opaque ink strokes (the base hugs narrow faces, pr32-round1 M2). */
export function lineBlush(head: Base['head']): string {
  const pts = blushPoints(blushBase(head.cheek, flatten(faceSegs(head))));
  return pts.filter((_, k) => k % 2 === 0).map(([x0, y0]) =>
    `<path d="M${n(x0)} ${n(y0)}l6 -10" fill="none" stroke="${LINE_INK}" stroke-width="3" stroke-linecap="round"/>`).join('');
}
