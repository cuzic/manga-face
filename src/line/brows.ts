import {CX, CY} from '../geometry.ts';
import type {Pt, Seg} from '../geometry.ts';
import type {Base} from '../params.ts';
import type {Preset} from '../presets.ts';
import {PRESETS} from '../presets.ts';
import {TRIG} from '../trig.ts';
import {LINE_INK, LINE_PAPER} from './style.ts';
import {taper} from './taper.ts';
import type {TaperReport} from './taper.ts';

const bbox = (pts: Pt[]): {top: number; bottom: number; left: number; right: number} => {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return {top: Math.min(...ys), bottom: Math.max(...ys), left: Math.min(...xs), right: Math.max(...xs)};
};

/** One line-art brow (ADR 0004 D1/D2): the centerline reuses the colored `browSvg` points, drawn as a tapered ink fill with a paper underlay (the same `d`, 2 units wider per side) directly below it. `points` and the box come from the taper outline (unrounded). */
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
  const mx = (ix + ox) / 2, my = (iy + oy) / 2 - 4;
  const center: Seg[] = [['M', [ix, iy]], ['Q', [mx, my], [ox, oy]]];
  const fill = taper(center, {max: thick * (bp.thickMul ?? 1), tip: 1.2, rampIn: 0.1, rampOut: 0.2});
  const side = s === -1 ? 'left' : 'right';
  return {
    svg: `<path d="${fill.d}" fill="${LINE_INK}"/>`,
    underlay: `<path d="${fill.d}" fill="${LINE_PAPER}" stroke="${LINE_PAPER}" stroke-width="4" stroke-linejoin="round"/>`,
    taper: {part: `brow-${side}`, widths: fill.widths},
    ...bbox(fill.points),
    points: fill.points,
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
