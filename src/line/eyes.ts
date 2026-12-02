import {CX, CY, dOf, faceHalfWidth, flatten, n} from '../geometry.ts';
import type {Pt, Seg} from '../geometry.ts';
import {resolveEye} from '../eyes.ts';
import {LASH} from '../params.ts';
import type {Base} from '../params.ts';
import {PRESETS} from '../presets.ts';
import {LINE_EYE_OVERRIDES} from './presets.ts';
import {LINE_GRAY, LINE_INK, LINE_PAPER} from './style.ts';
import {taper} from './taper.ts';
import type {TaperReport} from './taper.ts';

type ResolvedEye = ReturnType<typeof resolveEye>;

/** N points along `segs` at arc-length fractions t0..t1 (Math.sqrt only). */
const subpathByArc = (segs: Seg[], t0: number, t1: number, count: number): Pt[] => {
  const pts = flatten(segs);
  const first = pts[0] ?? [0, 0];
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] ?? first, b = pts[i] ?? first;
    cum.push((cum[cum.length - 1] ?? 0) + Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])));
  }
  const total = cum[cum.length - 1] ?? 0;
  if (total === 0) return Array.from({length: count}, () => [...first] as Pt);
  const at = (target: number): Pt => {
    let j = 0;
    while (j + 1 < cum.length - 1 && (cum[j + 1] ?? Infinity) < target) j++;
    const c0 = cum[j] ?? 0, c1 = cum[j + 1] ?? total;
    const a = pts[j] ?? first, b = pts[j + 1] ?? first;
    const span = c1 - c0;
    const t = span === 0 ? 0 : (target - c0) / span;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  return Array.from({length: count}, (_, i) => at(total * (t0 + (t1 - t0) * i / (count - 1))));
};

const bbox = (pts: Pt[]): {top: number; bottom: number; left: number; right: number} => {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return {top: Math.min(...ys), bottom: Math.max(...ys), left: Math.min(...xs), right: Math.max(...xs)};
};

/** One line-art eye (ADR 0004 D2): the paper opening, the 3-layer iris clipped to it, paper highlights, and the lid tapers. `e` is the public `resolveEye` result; only the lid/iris geometry is reused, the drawing is rewritten here. `points` are the drawn outline points the box is taken from (the iris and highlights are clipped inside the opening, so they add nothing). */
export function lineEye(e: ResolvedEye, s: -1 | 1, ex: number, ey: number, id: string): {svg: string; tapers: TaperReport[]; top: number; bottom: number; left: number; right: number; points: Pt[]} {
  const P = (x: number, y: number): Pt => [ex + s * x, ey + y];
  const a = e.w, b = s === -1 ? e.hL : e.h, oy = -e.tilt;
  const side = s === -1 ? 'left' : 'right';
  if (e.kind === 'arc') {
    const closed = taper([['M', P(-a, 3)], ['Q', P(0, 3 - b * 1.25), P(a, 3)]], {max: e.lidW, tip: 1.0, rampIn: 0.2, rampOut: 0.2});
    return {svg: `<path d="${closed.d}" fill="${LINE_INK}"/>`, tapers: [{part: `eye-${side}-closed`, widths: closed.widths}], ...bbox(closed.points), points: closed.points};
  }
  if (e.kind === 'arcDown' || e.kind === 'cross' || e.kind === 'dot') {
    throw new Error(`lineEye: ${e.kind} eyes are drawn at L3; L1b draws open, half and arc eyes only`);
  }
  const lid = e.lid;
  const top = (y: number): number => y * lid;
  const sq = e.squint;
  const upperSegs: Seg[] = [['M', P(-a, 2)], ['C', P(-a * 0.7, top(-b * 1.2)), P(a * 0.35, top(-b * 1.3)), P(a, oy)]];
  const lowerSegs: Seg[] = [['C', P(a * 0.55, b * (0.85 - sq * 0.8) - sq * 5), P(-a * 0.5, b * (0.95 - sq * 0.8) - sq * 5), P(-a, 2)], ['Z']];
  const shape = dOf(upperSegs) + dOf(lowerSegs);
  const rx = a * 0.64 * e.iris, ry = Math.min(b * 0.98, b * 0.98 * e.iris);
  const ix = e.lookX * s, iy = 3 + e.lookY;
  const icx = ex + s * ix, icy = (k: number): number => ey + iy + k;
  const iris = `<ellipse cx="${n(icx)}" cy="${n(icy(0))}" rx="${n(rx)}" ry="${n(ry)}" fill="${LINE_INK}"/>`
    + `<ellipse cx="${n(icx)}" cy="${n(icy(0))}" rx="${n(rx * 0.78)}" ry="${n(ry * 0.78)}" fill="${LINE_GRAY}"/>`
    + `<ellipse cx="${n(icx)}" cy="${n(icy(-ry * 0.05))}" rx="${n(rx * 0.42)}" ry="${n(ry * 0.5)}" fill="${LINE_INK}"/>`;
  const hi = `<ellipse cx="${n(ex + s * (ix - rx * 0.3))}" cy="${n(icy(-ry * 0.38))}" rx="${n(rx * 0.3)}" ry="${n(ry * 0.26)}" fill="${LINE_PAPER}"/>`
    + (e.hl === 2 ? `<circle cx="${n(ex + s * (ix + rx * 0.38))}" cy="${n(icy(ry * 0.42))}" r="${n(rx * 0.14)}" fill="${LINE_PAPER}"/>` : '')
    + `<circle cx="${n(icx + s * rx * 0.28)}" cy="${n(icy(-ry * 0.12))}" r="${n(Math.max(1.0, rx * 0.07))}" fill="${LINE_PAPER}"/>`;
  const lidSegs: Seg[] = [['M', P(-a - 1, 2)], ['C', P(-a * 0.7, top(-b * 1.2)), P(a * 0.35, top(-b * 1.3)), P(a + 1, oy)]];
  const upper = taper(lidSegs, {max: e.lidW, tip: 1.0, rampIn: 0.1, rampOut: 0, grow: 0.4});
  const flick = e.lashes
    ? taper([['M', P(a - 4, oy - 1)], ['Q', P(a + LASH * 0.6, oy - 2), P(a + LASH, oy - 9 - Math.max(0, e.tilt) * 0.2)]], {max: e.lidW, tip: 1.0, rampIn: 0, rampOut: 0.2})
    : null;
  const dblPts = subpathByArc(lidSegs, 0.3, 0.9, 13).map(([x, y]): Pt => [x, y - (b * 0.22 + e.lidW)]);
  const dblFirst = dblPts[0] ?? [ex, ey];
  const dbl = taper([['M', dblFirst], ...dblPts.slice(1).map((p): Seg => ['L', p])], {max: 2.9, tip: 0.8, rampIn: 0.2, rampOut: 0.2});
  // The lower lid traces the outer half of the opening's lower line (the line runs
  // from the outer corner, so arc-length t 0..0.5), shifted down 1.5 (pr30-round1 m3).
  const lowerPts = subpathByArc([['M', P(a, oy)], ...lowerSegs], 0, 0.5, 13).map(([x, y]): Pt => [x, y + 1.5]);
  const lowerFirst = lowerPts[0] ?? [ex, ey];
  const lower = taper([['M', lowerFirst], ...lowerPts.slice(1).map((p): Seg => ['L', p])], {max: 2.9, tip: 0.8, rampIn: 0.2, rampOut: 0.2});
  const svg = `<clipPath id="${id}"><path d="${shape}"/></clipPath><path d="${shape}" fill="${LINE_PAPER}"/>`
    + `<g clip-path="url(#${id})">${iris}${hi}</g>`
    + `<path d="${lower.d}" fill="${LINE_INK}"/><path d="${dbl.d}" fill="${LINE_INK}"/><path d="${upper.d}" fill="${LINE_INK}"/>`
    + (flick ? `<path d="${flick.d}" fill="${LINE_INK}"/>` : '');
  const tapers: TaperReport[] = [
    {part: `eye-${side}-lower`, widths: lower.widths},
    {part: `eye-${side}-double`, widths: dbl.widths},
    {part: `eye-${side}-lid`, widths: upper.widths},
    ...(flick ? [{part: `eye-${side}-flick`, widths: flick.widths}] : []),
  ];
  const points = [...flatten([...upperSegs, ...lowerSegs]), ...lower.points, ...dbl.points, ...upper.points, ...(flick ? flick.points : [])];
  return {svg, tapers, ...bbox(points), points};
}

export interface LineEyeBox {top: number; bottom: number; left: number; right: number}

/**
 * The line-art eye-outside-face check on one eye's drawn points (ADR 0004 D3, pr30-round2 m1): every
 * point must fit in `faceHalfWidth - 4` at its own height. A y outside the face outline's vertical
 * span reads half width 0, so it always fails. Returns the worst point's y with its values, or null
 * when every point fits. The flick points are included, so the ADR's "including the flick" holds.
 */
export function eyeOutsideFace(face: Pt[], points: Pt[]): {y: number; far: number; limit: number} | null {
  let worst: {y: number; far: number; limit: number} | null = null;
  for (const [x, y] of points) {
    const far = Math.abs(x - CX);
    const limit = faceHalfWidth(face, y) - 4;
    if (far > limit && (!worst || far - limit > worst.far - worst.limit)) worst = {y, far, limit};
  }
  return worst;
}

/** The line-art eyes-touch check on one expression's pair (pr30-round1 n1): the inner edges are under 4 apart, or an inner edge crosses CX. `left` is the left-eye box, `right` the right-eye box. */
export function eyesTouch(left: LineEyeBox, right: LineEyeBox): boolean {
  return right.left - left.right < 4 || right.left < CX || left.right > CX;
}

/** Both line-art eyes of one expression: the public preset with the line overrides, resolved and placed like the colored eyes. `boxes` feed the eyes-touch check, `points` the outside-face check. */
export function lineEyes(ch: Base, expression: string): {svg: string; tapers: TaperReport[]; boxes: [LineEyeBox, LineEyeBox]; points: [Pt[], Pt[]]} {
  const pr = PRESETS[expression];
  if (!pr) throw new Error(`unknown expression ${expression}`);
  const e = resolveEye(ch.eyes, {...pr.eye, ...LINE_EYE_OVERRIDES[expression]});
  const eyeY = CY + ch.eyes.y, gap = ch.eyes.gap;
  const l = lineEye(e, -1, CX - gap, eyeY, 'el');
  const r = lineEye(e, 1, CX + gap, eyeY, 'er');
  return {svg: l.svg + r.svg, tapers: [...l.tapers, ...r.tapers],
    boxes: [
      {top: l.top, bottom: l.bottom, left: l.left, right: l.right},
      {top: r.top, bottom: r.bottom, left: r.left, right: r.right},
    ],
    points: [l.points, r.points]};
}
