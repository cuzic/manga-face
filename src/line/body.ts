import {CX, CY, HEAD_R, dOf, faceSegs, n} from '../geometry.ts';
import type {Seg} from '../geometry.ts';
import type {Base} from '../params.ts';
import {EAR_W, LINE_INK, LINE_PAPER, OUTLINE_W} from './style.ts';
import {taper} from './taper.ts';
import type {TaperReport} from './taper.ts';

/** The face outline, paper-backed with one ink stroke (the cheek-to-chin line is single; the chin follows `head`). `fill` overrides the paper for the pixel negative control (measurement-only). */
export const faceSvg = (head: Base['head'], fill: string = LINE_PAPER): string =>
  `<path d="${dOf(faceSegs(head))}" fill="${fill}" stroke="${LINE_INK}" stroke-width="${OUTLINE_W}" stroke-linejoin="round"/>`;

/** The ears outside the outline, each with one short inner arc centred on the visible strip (a taper, measured for D6). */
export function earsSvg(head: Base['head']): {svg: string; tapers: TaperReport[]} {
  const parts: string[] = [];
  const tapers: TaperReport[] = [];
  for (const s of [-1, 1] as const) {
    const ex = CX + s * head.cheek;
    const inner = taper(
      [['M', [ex + s * 5.6, CY + 6]], ['Q', [ex + s * 7.2, CY + 14], [ex + s * 5.6, CY + 22]]],
      {max: 3, tip: 1, rampIn: 0.2, rampOut: 0.2},
    );
    tapers.push({part: s === -1 ? 'ear-inner-left' : 'ear-inner-right', widths: inner.widths});
    parts.push(`<ellipse cx="${ex}" cy="${CY + 14}" rx="11" ry="16" fill="${LINE_PAPER}" stroke="${LINE_INK}" stroke-width="${EAR_W}"/>`);
    parts.push(`<path d="${inner.d}" fill="${LINE_INK}"/>`);
  }
  return {svg: parts.join(''), tapers};
}

// The neck and body keep the colored shapes (rewritten here; the colored side goes away at the switch).
// Path data derived from imports stays function-local: esbuild retains top-level consts that reference
// imports, which the tree-shaking check would flag.
const BODY_D = 'M20 360C20 292 64 262 118 252Q150 270 182 252C236 262 280 292 280 360Z';
/** The body with its collar line (an outline of the torso group, like the body itself). */
export function bodySvg(): string {
  const collarD = `M118 252Q${CX} 296 182 252`;
  return `<path d="${BODY_D}" fill="${LINE_PAPER}" stroke="${LINE_INK}" stroke-width="${OUTLINE_W}" stroke-linejoin="round"/>`
    + `<path d="${collarD}" fill="none" stroke="${LINE_INK}" stroke-width="${OUTLINE_W}" stroke-linecap="round"/>`;
}
/** The neck. */
export function neckSvg(): string {
  const neckD = `M${CX - 24} ${CY + 70}L${CX - 24} ${CY + 118}Q${CX} ${CY + 136} ${CX + 24} ${CY + 118}L${CX + 24} ${CY + 70}Z`;
  return `<path d="${neckD}" fill="${LINE_PAPER}" stroke="${LINE_INK}" stroke-width="${OUTLINE_W}" stroke-linejoin="round"/>`;
}

// The temporary hair (L1a) sits on the head circle + 6 (L2 replaces it with parametric locks).
const tempHairR = (): number => HEAD_R + 6;
/** The upper arc of the temporary hair, from ear-root height (CY + 6), closed below the face. Quarter-circle cubics (kappa 0.5523), no trigonometry. */
export function tempHairSvg(): string {
  const r = tempHairR();
  const q = Math.sqrt(r * r - 6 * 6);
  const k = 0.5523 * r;
  const segs: Seg[] = [
    ['M', [CX - q, CY + 6]],
    ['C', [CX - q, CY + 6 - k], [CX - k, CY - r], [CX, CY - r]],
    ['C', [CX + k, CY - r], [CX + q, CY + 6 - k], [CX + q, CY + 6]],
    ['Z'],
  ];
  return `<path d="${dOf(segs)}" fill="${LINE_PAPER}" stroke="${LINE_INK}" stroke-width="${OUTLINE_W}" stroke-linejoin="round"/>`;
}
/** The declared top: the arc apex minus half the stroke and the 0.5 anchor margin (the hair.ts convention), so it stays above the raster top. */
export const tempHairTop = (): number => n(CY - tempHairR() - OUTLINE_W / 2 - 0.5);
