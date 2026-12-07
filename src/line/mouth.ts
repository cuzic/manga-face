import {CX, CY, faceSegs, flatten, n} from '../geometry.ts';
import type {Pt, Seg} from '../geometry.ts';
import type {Base} from '../params.ts';
import type {Preset} from '../presets.ts';
import {LINE_GRAY, LINE_INK, OUTLINE_W} from './style.ts';
import {distToPoly, taper} from './taper.ts';
import type {TaperReport} from './taper.ts';

/** Half the closed-mouth outline width: the flattened curve points grow by this on every side. */
const OUTLINE_HALF = 1.8;
/** The paper kept between the face outline stroke and a feature's ink (pr32-round2 M1: about 0.7 px on stage). */
const PAPER_GAP = 2;
/** The cheek-slash ink radius past each slash end (the slashes are 3-wide strokes with round caps). */
const BLUSH_R = 1.5;
/** The clearance comparison tolerance: a point exactly at the limit lands within 1 ulp of it in floating point. */
const EPS = 1e-9;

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

/** One drawn point's clearance to the face outline: its position, its shortest distance to the outline centreline, the required limit, and whether it sits outside the outline. */
export interface OutlineClearance {x: number; y: number; dist: number; limit: number; outside: boolean}

/** True when the point sits inside the closed outline (ray casting, arithmetic only; points on the edge count as inside). */
const insideOutline = (poly: Pt[], p: Pt): boolean => {
  let inside = false;
  for (let i = 0; i < poly.length; i++) {
    // biome-ignore lint/style/noNonNullAssertion: The loop bounds and wraparound keep both indices within the polyline.
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    if ((a[1] > p[1]) !== (b[1] > p[1])) {
      const x = a[0] + (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]);
      if (p[0] < x) inside = !inside;
    }
  }
  return inside;
};

/**
 * The normal-direction clearance of drawn points to the face outline (pr32-round2 M1): every point
 * must sit inside the outline and keep `OUTLINE_W / 2 + 2 + r` from its centreline (half the outline
 * stroke, then paper, then the ink still painted past the point). `r` is 0 for taper outline points
 * (already the ink edge), half the stroke for flattened closed curves, the cap radius for slash ends.
 * A horizontal margin shrinks where the jaw slopes; the perpendicular distance does not. Returns the
 * worst point (an outside point first, else the smallest clearance), or null when every point clears.
 */
export function outlineClearance(face: Pt[], points: Pt[], r: number): OutlineClearance | null {
  const limit = OUTLINE_W / 2 + PAPER_GAP + r;
  // biome-ignore lint/style/noNonNullAssertion: The flattened face outline always holds points.
  const closed: Pt[] = face.length > 0 ? [...face, face[0]!] : [];
  let worst: OutlineClearance | null = null;
  for (const [x, y] of points) {
    const dist = distToPoly([x, y], closed);
    const outside = !insideOutline(face, [x, y]);
    if (outside || dist + EPS < limit) {
      const v = {x, y, dist, limit, outside};
      if (!worst || (v.outside && !worst.outside)
        || (v.outside === worst.outside && dist - limit < worst.dist - worst.limit)) worst = v;
    }
  }
  return worst;
}

/**
 * The line-art mouth-outside-face check on one mouth's drawn points (pr32-round2 M1): every point
 * clears the face outline in the normal direction (the shared `outlineClearance`). Taper mouths
 * (flat, smile) check the taper outline points as drawn (`r` 0); closed mouths (open, o) grow each
 * flattened point by half the outline (1.8). Returns the worst point, or null when every point fits.
 */
export function mouthOutsideFace(face: Pt[], mouth: {points: Pt[]; tapers: TaperReport[]}): OutlineClearance | null {
  return outlineClearance(face, mouth.points, mouth.tapers.length > 0 ? 0 : OUTLINE_HALF);
}

/**
 * The cheek-slash base (pr32-round3 M1): the colored offset `W - 34`, stepped down by 0.5 until every
 * drawn slash end clears the shared outline check (`blushOutsideFace`, the 1.5 cap circle). The first
 * clearing value wins (at most 60 tries); when none clears, the last value is drawn and the check reports
 * it. The steps count integer halves (`(start2 - k) / 2`), so every candidate is exact.
 */
export function blushBase(cheek: number, face: Pt[]): number {
  const start2 = Math.round((cheek - 34) * 2);
  let last = start2 / 2;
  for (let k = 0; k < 60; k++) {
    last = (start2 - k) / 2;
    if (blushOutsideFace(face, blushPoints(last)) === null) return last;
  }
  return last;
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
 * The line-art blush-outside-face check on the slash endpoints (pr32-round2 M1): every end clears the
 * face outline in the normal direction (the shared `outlineClearance`, `r` the 1.5 cap circle).
 * Returns the worst end, or null when every end fits.
 */
export function blushOutsideFace(face: Pt[], points: Pt[]): OutlineClearance | null {
  return outlineClearance(face, points, BLUSH_R);
}

/** The 6 cheek-slash segments for one base, paired from the drawn endpoints (the drawing and the checks share the points, so the three never diverge). Slashes 0-2 sit left of the mouth, 3-5 right of it. */
export function blushSegs(base: number): Array<[Pt, Pt]> {
  const pts = blushPoints(base);
  const segs: Array<[Pt, Pt]> = [];
  for (let k = 0; k + 1 < pts.length; k += 2) {
    // biome-ignore lint/style/noNonNullAssertion: blushPoints always emits 12 endpoints, paired per slash.
    segs.push([pts[k]!, pts[k + 1]!]);
  }
  return segs;
}

/** One slash segment's clearance to the drawn mouth: the segment index, the shortest distance, and the required limit. */
export interface BlushMouthClearance {slash: number; dist: number; limit: number}

/**
 * The line-art blush-into-mouth check (pr32-round2 M2): every slash segment keeps `1.5 + 2 + r`
 * from every drawn mouth point (the slash ink radius, then paper, then the mouth ink still painted
 * past the point: 0 for taper outlines, half the outline for flattened closed curves). Returns the
 * worst segment, or null when every segment clears. The caller checks the blush expressions only.
 */
export function blushIntoMouth(segs: Array<readonly [Pt, Pt]>, mouth: {points: Pt[]; tapers: TaperReport[]}): BlushMouthClearance | null {
  const limit = BLUSH_R + PAPER_GAP + (mouth.tapers.length > 0 ? 0 : OUTLINE_HALF);
  let worst: BlushMouthClearance | null = null;
  segs.forEach(([a, b], slash) => {
    for (const p of mouth.points) {
      const dist = distToPoly(p, [a, b]);
      if (dist + EPS < limit && (!worst || dist < worst.dist)) worst = {slash, dist, limit};
    }
  });
  return worst;
}

/** The cheek slashes (ADR 0004 D4): the colored offsets, redrawn as short opaque ink strokes (the base steps in on narrow faces until the outline check clears, pr32-round3 M1). */
export function lineBlush(head: Base['head']): string {
  const pts = blushPoints(blushBase(head.cheek, flatten(faceSegs(head))));
  return pts.filter((_, k) => k % 2 === 0).map(([x0, y0]) =>
    `<path d="M${n(x0)} ${n(y0)}l6 -10" fill="none" stroke="${LINE_INK}" stroke-width="3" stroke-linecap="round"/>`).join('');
}
