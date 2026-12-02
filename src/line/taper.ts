import {flatten, n} from '../geometry.ts';
import type {Pt, Seg} from '../geometry.ts';
import {MIN_OPEN_W} from './style.ts';

/** The width profile of a tapered fill (ramps are fractions of the centerline length, ADR 0004 D1). */
export interface TaperShape {max: number; tip: number; rampIn: number; rampOut: number}
/** A closed tapered fill (`M…L…Z`, ink-filled by the caller) with the D6 width samples. */
export interface TaperFill {d: string; widths: number[]}
/** A taper's measured widths, named by the part it belongs to. */
export interface TaperReport {part: string; widths: number[]}

const POINTS = 25;

const widthAt = (shape: TaperShape, t: number): number => {
  const fIn = shape.rampIn === 0 ? 1 : t / shape.rampIn;
  const fOut = shape.rampOut === 0 ? 1 : (1 - t) / shape.rampOut;
  return shape.tip + (shape.max - shape.tip) * Math.min(1, fIn, fOut);
};

/** Resamples the polyline to POINTS evenly spaced points by arc length (linear interpolation; Math.sqrt only). */
const resample = (pts: Pt[]): Pt[] => {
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

/** A tapered filled shape along the centerline: both sides offset by half the width, closed (`M…L…Z`). `widths` measures the emitted shape across the 20–80% middle at 10 points (ADR 0004 D6). */
export function taper(center: Seg[], shape: TaperShape): TaperFill {
  if (!(shape.rampIn >= 0 && shape.rampIn <= 0.2)) throw new Error(`taper: rampIn ${shape.rampIn} is outside 0..0.2; keep the ramps within 0..0.2 of the centerline length`);
  if (!(shape.rampOut >= 0 && shape.rampOut <= 0.2)) throw new Error(`taper: rampOut ${shape.rampOut} is outside 0..0.2; keep the ramps within 0..0.2 of the centerline length`);
  if (!Number.isFinite(shape.max)) throw new Error(`taper: max ${shape.max} is not finite; use a finite max >= ${MIN_OPEN_W}`);
  if (!(shape.max >= MIN_OPEN_W)) throw new Error(`taper: max ${shape.max} is below the minimum open width ${MIN_OPEN_W}; use max >= ${MIN_OPEN_W}`);
  if (!Number.isFinite(shape.tip)) throw new Error(`taper: tip ${shape.tip} is not finite; use a finite tip with 0 < tip <= max`);
  if (!(shape.tip > 0 && shape.tip <= shape.max)) throw new Error(`taper: tip ${shape.tip} is outside 0 < tip <= max (${shape.max}); keep the tip within 0 < tip <= max`);
  const pts = flatten(center);
  if (pts.length === 0) throw new Error('taper: the centerline is empty; pass at least one segment');
  const sampled = resample(pts);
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
  const d = [...left, ...[...right].reverse()].map((q, i) => `${i === 0 ? 'M' : 'L'}${n(q[0])} ${n(q[1])}`).join('') + 'Z';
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
    const t = 0.2 + 0.6 * i / 9;
    const l = side(left, t), r = side(right, t);
    // The local tangent from the resampled neighbors; the width is the side-to-side
    // distance projected onto its normal, so a collapsed (tangent-offset) shape reads ~0.
    const k = Math.min(POINTS - 2, Math.max(1, Math.round(t * (POINTS - 1))));
    const ta = at(k - 1), tb = at(k + 1);
    let tx = tb[0] - ta[0], ty = tb[1] - ta[1];
    const tl = Math.sqrt(tx * tx + ty * ty);
    if (tl === 0) { tx = 1; ty = 0; }
    const m = tl === 0 ? 1 : tl;
    const dx = l[0] - r[0], dy = l[1] - r[1];
    widths.push(n(Math.abs(dx * (-ty / m) + dy * (tx / m))));
  }
  return {d, widths};
}
