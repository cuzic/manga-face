import {flatten, n} from '../geometry.ts';
import type {Pt, Seg} from '../geometry.ts';
import {MIN_OPEN_W} from './style.ts';

/** The width profile of a tapered fill (ramps are fractions of the centerline length, ADR 0004 D1). `grow` thins the start: the width is multiplied by `1 - grow * (1 - t)`. */
export interface TaperShape {max: number; tip: number; rampIn: number; rampOut: number; grow?: number}
/** A closed tapered fill (`M…l…Z`, ink-filled by the caller) with the D6 width samples and the emitted outline points (unrounded, for bounding boxes). */
export interface TaperFill {d: string; widths: number[]; points: Pt[]}
/** A taper's measured widths, named by the part it belongs to. */
export interface TaperReport {part: string; widths: number[]}

const POINTS = 25;

const widthAt = (shape: TaperShape, t: number): number => {
  const fIn = shape.rampIn === 0 ? 1 : t / shape.rampIn;
  const fOut = shape.rampOut === 0 ? 1 : (1 - t) / shape.rampOut;
  return (shape.tip + (shape.max - shape.tip) * Math.min(1, fIn, fOut)) * (1 - (shape.grow ?? 0) * (1 - t));
};

/** Shortest distance from a point to a segment (Math.sqrt only). */
const distToSeg = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  const qx = p[0] - (a[0] + dx * t), qy = p[1] - (a[1] + dy * t);
  return Math.sqrt(qx * qx + qy * qy);
};

/** Shortest distance from a point to an open polyline (Math.sqrt only). Exported for the brow lens width (ADR 0004 D6): the same cross-distance measure, not a rewrite. */
export const distToPoly = (p: Pt, poly: Pt[]): number => {
  let best = Infinity;
  for (let i = 0; i + 1 < poly.length; i++) {
    const a = poly[i], b = poly[i + 1];
    if (!a || !b) continue;
    best = Math.min(best, distToSeg(p, a, b));
  }
  return best;
};

/** Resamples the polyline to POINTS evenly spaced points by arc length (linear interpolation; Math.sqrt only). Exported for the brow lens width (ADR 0004 D6): the same even sampling, not a rewrite. */
export const resample = (pts: Pt[]): Pt[] => {
  const first = pts[0];
  if (!first) return [];
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (!a || !b) continue;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    cum.push((cum[cum.length - 1] ?? 0) + Math.sqrt(dx * dx + dy * dy));
  }
  const total = cum[cum.length - 1] ?? 0;
  if (total === 0) return Array.from({length: POINTS}, () => [...first] as Pt);
  const out: Pt[] = [];
  let j = 0;
  for (let k = 0; k < POINTS; k++) {
    const target = total * k / (POINTS - 1);
    while (j + 1 < cum.length - 1 && (cum[j + 1] ?? Infinity) < target) j++;
    const c0 = cum[j] ?? 0, c1 = cum[j + 1] ?? total;
    const a = pts[j] ?? first, b = pts[j + 1] ?? first;
    const span = c1 - c0;
    const t = span === 0 ? 0 : (target - c0) / span;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
};

/** A tapered filled shape along the centerline: both sides offset by half the width, closed (`M…l…Z`, relative after the first absolute point). `widths` measures the emitted shape across the 20–80% middle at 10 points (ADR 0004 D6). */
export function taper(center: Seg[], shape: TaperShape): TaperFill {
  if (!(shape.rampIn >= 0 && shape.rampIn <= 0.2)) throw new Error(`taper: rampIn ${shape.rampIn} is outside 0..0.2; keep the ramps within 0..0.2 of the centerline length`);
  if (!(shape.rampOut >= 0 && shape.rampOut <= 0.2)) throw new Error(`taper: rampOut ${shape.rampOut} is outside 0..0.2; keep the ramps within 0..0.2 of the centerline length`);
  if (!Number.isFinite(shape.max)) throw new Error(`taper: max ${shape.max} is not finite; use a finite max >= ${MIN_OPEN_W}`);
  if (!(shape.max >= MIN_OPEN_W)) throw new Error(`taper: max ${shape.max} is below the minimum open width ${MIN_OPEN_W}; use max >= ${MIN_OPEN_W}`);
  if (!Number.isFinite(shape.tip)) throw new Error(`taper: tip ${shape.tip} is not finite; use a finite tip with 0 < tip <= max`);
  if (!(shape.tip > 0 && shape.tip <= shape.max)) throw new Error(`taper: tip ${shape.tip} is outside 0 < tip <= max (${shape.max}); keep the tip within 0 < tip <= max`);
  if (!((shape.grow ?? 0) >= 0 && (shape.grow ?? 0) <= 0.5)) throw new Error(`taper: grow ${shape.grow} is outside 0..0.5; keep grow within 0..0.5 so the start stays visible`);
  // 40 subdivisions per curve: with the default 10, a smooth but curvy lid reads a
  // false corner (31 degrees) where the true resampled bend is 25 degrees.
  const pts = flatten(center, 40);
  if (pts.length === 0) throw new Error('taper: the centerline is empty; pass at least one segment');
  const sampled = resample(pts);
  // No corners: the angle between two adjacent resampled spans must stay within
  // 30 degrees (cos >= 0.866 from the dot product; Math.sqrt only), so the D6
  // widths cannot miss a pinch between samples (pr30-round1 m1).
  for (let k = 0; k + 2 < sampled.length; k++) {
    const p = sampled[k] ?? [0, 0], q = sampled[k + 1] ?? [0, 0], r = sampled[k + 2] ?? [0, 0];
    const ux = q[0] - p[0], uy = q[1] - p[1], vx = r[0] - q[0], vy = r[1] - q[1];
    const lu = Math.sqrt(ux * ux + uy * uy), lv = Math.sqrt(vx * vx + vy * vy);
    if (lu === 0 || lv === 0) continue;
    const cos = (ux * vx + uy * vy) / (lu * lv);
    if (cos < 0.866) throw new Error(`taper: the centerline bends past 30 degrees (cos ${Math.round(cos * 1000) / 1000} < 0.866); draw the corner as two tapers`);
  }
  const at = (k: number): Pt => sampled[Math.min(sampled.length - 1, Math.max(0, k))] ?? [0, 0];
  const left: Pt[] = [], right: Pt[] = [];
  for (let k = 0; k < sampled.length; k++) {
    const p = at(k), a = at(k - 1), b = at(k + 1);
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) { dx = 1; dy = 0; }
    const m = len === 0 ? 1 : len;
    const w = widthAt(shape, k / (POINTS - 1)) / 2;
    left.push([p[0] + (-dy / m) * w, p[1] + (dx / m) * w]);
    right.push([p[0] - (-dy / m) * w, p[1] - (dx / m) * w]);
  }
  // Relative emission: the diffs come from the rounded absolute coordinates (integer tenths),
  // so the drawn points match the absolute form to the last unit and no rounding error piles up.
  // The pairs share one `l`; the space before a `-` is dropped.
  const outline = [...left, ...[...right].reverse()];
  const rx = outline.map(q => Math.round(q[0] * 10));
  const ry = outline.map(q => Math.round(q[1] * 10));
  const rel: string[] = [];
  for (let i = 1; i < outline.length; i++) {
    rel.push(String(((rx[i] ?? 0) - (rx[i - 1] ?? 0)) / 10), String(((ry[i] ?? 0) - (ry[i - 1] ?? 0)) / 10));
  }
  const d = `M${(rx[0] ?? 0) / 10} ${(ry[0] ?? 0) / 10}l` + rel.map((t, i) => `${i === 0 || t.startsWith('-') ? '' : ' '}${t}`).join('') + 'Z';
  // Measure the emitted sides (linearly interpolated between the resampled points), not the formula,
  // so an offset bug shows up in the D6 widths.
  const side = (arr: Pt[], t: number): Pt => {
    const f = t * (POINTS - 1);
    const k = Math.min(POINTS - 2, Math.max(0, Math.floor(f)));
    const u = Math.min(1, Math.max(0, f - k));
    const a = arr[k] ?? [0, 0], b = arr[k + 1] ?? [0, 0];
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  };
  const widths: number[] = [];
  for (let i = 0; i < 10; i++) {
    // Midpoints of the 10 sub-intervals of the 20-80% middle: the t=0.2/0.8
    // endpoints catch a diagonal shortcut onto the sloped ramp, which is ramp
    // geometry, not the corner pinch D6 measures (issue #28 Q1).
    const t = 0.2 + 0.6 * (i + 0.5) / 10;
    const l = side(left, t), r = side(right, t);
    // The drawn thickness: the shorter of the two cross distances to the whole
    // opposite side, so a pinch at a corner reads below the full width.
    widths.push(n(Math.min(distToPoly(l, right), distToPoly(r, left))));
  }
  return {d, widths, points: outline};
}
