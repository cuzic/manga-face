import {CX, CY, flatten, n} from '../geometry.ts';
import type {Pt, Seg} from '../geometry.ts';
import type {Base} from '../params.ts';
import type {Preset} from '../presets.ts';
import {PRESETS} from '../presets.ts';
import {TRIG} from '../trig.ts';
import {LINE_INK, LINE_PAPER} from './style.ts';
import {distToPoly, resample} from './taper.ts';
import type {TaperReport} from './taper.ts';

/** The brow ink outline (the same value as the colored BROW_STROKE). */
const BROW_W = 1.5;
/** The brow paper underlay (the ink outline + 2 units per side, the same as the colored browKeyline). */
const BROW_KEY_W = 5.5;

/** Point at arc-length fraction t of an evenly resampled side (the same interpolation taper.ts uses). */
const sideAt = (side: Pt[], t: number): Pt => {
  const m = side.length;
  const f = t * (m - 1);
  const k = Math.min(m - 2, Math.max(0, Math.floor(f)));
  const u = Math.min(1, Math.max(0, f - k));
  const a = side[k] ?? [0, 0], b = side[k + 1] ?? [0, 0];
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
};

/** The D6 widths of the brow lens: the taper cross-distance (the shorter of the two side-to-side distances) at 10 points of the 20-80% middle, plus the ink outline. The upper and lower edges run inner nose-side to outer tail-side, evenly resampled like a taper. */
const lensWidths = (upper: Pt[], lower: Pt[]): number[] => {
  const widths: number[] = [];
  for (let i = 0; i < 10; i++) {
    const t = 0.2 + 0.6 * (i + 0.5) / 10;
    const u = sideAt(upper, t), l = sideAt(lower, t);
    widths.push(n(Math.min(distToPoly(u, lower), distToPoly(l, upper)) + BROW_W));
  }
  return widths;
};

/** One line-art brow (ADR 0004 D1/D2): the colored `browSvg` lens (the same centerline, t and d), redrawn in line ink with a paper underlay (the same `d`, 2 units wider per side) directly below it. The box matches the colored `built` (the bottom grows by half the outline). `points` are the flattened lens outline (unrounded). Not imported from the colored renderer (the L1b promise): the curves are duplicated like the nose and mouth, and pinned by the same-d test. */
export function lineBrow(bp: Preset['brow'], thick: number, s: -1 | 1, ex: number, ey: number, eyeH: number, dy0: number): {svg: string; underlay: string; taper: TaperReport; top: number; bottom: number; left: number; right: number; points: Pt[]} {
  const {angle} = bp;
  const trig = angle >= -45 && angle <= 45 ? TRIG[Math.round(angle) + 45] : undefined;
  if (!trig) {
    throw new RangeError(`Brow angle ${bp.angle} is outside the supported range. Use an angle between -45 and 45 degrees.`);
  }
  const len = 36, raise = bp.raise ? (s === 1 ? bp.raise[1] : bp.raise[0]) : 0;
  const y0 = ey - eyeH - 16 + dy0 + (bp.dy ?? 0) - raise;
  const [cs, sn] = trig, dx = cs * len / 2, dy = sn * len / 2;
  const ix = ex - s * dx, iy = y0 + dy, ox = ex + s * dx, oy = y0 - dy;
  const t = thick * (bp.thickMul ?? 1) / 2, mx = (ix + ox) / 2, my = (iy + oy) / 2 - 4;
  const d = `M${n(ix)} ${n(iy - t)}Q${n(mx)} ${n(my - t)} ${n(ox)} ${n(oy)}Q${n(mx)} ${n(my + t)} ${n(ix)} ${n(iy + t)}Z`;
  const poly = flatten([['M', [ix, iy - t]], ['Q', [mx, my - t], [ox, oy]], ['Q', [mx, my + t], [ix, iy + t]]]);
  const upper: Seg[] = [['M', [ix, iy - t]], ['Q', [mx, my - t], [ox, oy]]];
  const lower: Seg[] = [['M', [ix, iy + t]], ['Q', [mx, my + t], [ox, oy]]];
  const widths = lensWidths(resample(flatten(upper, 40)), resample(flatten(lower, 40)));
  const side = s === -1 ? 'left' : 'right';
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  return {
    svg: `<path d="${d}" fill="${LINE_INK}" stroke="${LINE_INK}" stroke-width="${BROW_W}" stroke-linejoin="round"/>`,
    underlay: `<path d="${d}" fill="${LINE_PAPER}" stroke="${LINE_PAPER}" stroke-width="${BROW_KEY_W}" stroke-linejoin="round"/>`,
    taper: {part: `brow-${side}`, widths},
    top: Math.min(...ys),
    bottom: Math.max(...ys) + BROW_W / 2,
    left: Math.min(...xs),
    right: Math.max(...xs),
    points: poly,
  };
}

export interface LineBrowBox {top: number; bottom: number; left: number; right: number}

/** Both line-art brows of one expression: the public preset, placed like the colored brows. `boxes` feed the brow-into-eye check. */
export function lineBrows(ch: Base, expression: string): {svg: string; underlay: string; tapers: TaperReport[]; boxes: [LineBrowBox, LineBrowBox]; points: [Pt[], Pt[]]} {
  const pr = PRESETS[expression];
  if (!pr) throw new Error(`unknown expression ${expression}`);
  const eyeY = CY + ch.eyes.y, gap = ch.eyes.gap;
  const l = lineBrow(pr.brow, ch.brows.thick, -1, CX - gap, eyeY, ch.eyes.h, ch.brows.dy);
  const r = lineBrow(pr.brow, ch.brows.thick, 1, CX + gap, eyeY, ch.eyes.h, ch.brows.dy);
  return {svg: l.svg + r.svg, underlay: l.underlay + r.underlay, tapers: [l.taper, r.taper],
    boxes: [
      {top: l.top, bottom: l.bottom, left: l.left, right: l.right},
      {top: r.top, bottom: r.bottom, left: r.left, right: r.right},
    ],
    points: [l.points, r.points]};
}
