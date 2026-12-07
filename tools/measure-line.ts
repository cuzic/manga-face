// The line-art section of `node tools/measure.ts [--check]` (ADR 0004 D5): determinism (Node twice and
// Chromium), minimum width, top anchors by raster, the invariant grid, and fragment sizes. The page must already
// run the raster helper (`__ras`, installed by tools/measure.ts).
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import type {Page} from 'playwright-chromium';
import {BOX, CHARACTERS, type Character} from '../src/index.ts';
import {clamp} from '../src/params.ts';
import {LINE_EXPRS, LINE_INK, LINE_PAPER, LINE_RANGES, MIN_OPEN_W, lineEyeViolations, lineEyes, lineFragment, lineNormalize, lineValidate} from '../src/line/index.ts';
import {FEATURE_MIN_FRACTION, judgeLinePixels} from './measure-check.ts';

/** The darkest comic background tint (svg-diagram `dist/lib/tokens.js` `PALETTE.amber.soft`, used as `COLOR.warm` by `dist/lib/comic/constants.js` for `bg.tint: 'warm'`; svg-diagram 0.5.0, git dep 7481652). Of the three tints its luminance is lowest (warm #f1e3d3 0.7834, cool #dce9f7 0.8021, plain #ffffff 1.0000), so the line pixel check lays it under the fragment as the dark case. */
const LINE_DARK_BG = '#f1e3d3';
/** The pixel negative-control face fill (measurement only, never shipped in output): ink (#22201b) against it is 1.76:1, below the 3:1 floor, so the control run must miss a floor while the paper-face run passes. */
const LINE_CONTROL_FACE = '#4a4740';

const LINE_PEOPLE: ReadonlyArray<readonly [string, Character]> = [['a', CHARACTERS.a], ['b', CHARACTERS.b], ['m', CHARACTERS.m]];
/** One fragment ≤ 10 KB (ADR 0001 D7). */
const FRAGMENT_MAX = 10 * 1024;

/** The L1b invariant grid (ADR 0004 L1b): each head and eye LINE_RANGES range at its low end, stepped middle and high end (the rest from character a, lashes true and false), plus the narrowest face with the widest eyes and the low-jaw short-face wide-eye combos. */
export function lineGrid(): Character[] {
  const out: Character[] = [];
  const items: ReadonlyArray<readonly ['head' | 'eyes', string]> = [
    ['head', 'cheek'], ['head', 'chin'], ['head', 'jaw'], ['head', 'chinW'],
    ['eyes', 'w'], ['eyes', 'h'], ['eyes', 'tilt'], ['eyes', 'iris'], ['eyes', 'y'], ['eyes', 'gap'], ['eyes', 'lidW'],
  ];
  for (const [group, field] of items) {
    const range = LINE_RANGES[`${group}.${field}` as keyof typeof LINE_RANGES];
    const [lo, hi] = range;
    for (const v of [lo, clamp((lo + hi) / 2, range), hi]) for (const lashes of [true, false]) {
      const c = structuredClone(CHARACTERS.a) as Character;
      (c[group] as Record<string, number | boolean>)[field] = v;
      c.eyes.lashes = lashes;
      out.push(c);
    }
  }
  const narrow = structuredClone(CHARACTERS.a) as Character;
  narrow.head.cheek = LINE_RANGES['head.cheek'][0];
  narrow.eyes.w = LINE_RANGES['eyes.w'][1];
  narrow.eyes.gap = LINE_RANGES['eyes.gap'][1];
  out.push(narrow);
  // pr30-round1 M1: a low-jaw short face with tall low eyes (lashes on and off).
  for (const lashes of [true, false]) {
    const low = structuredClone(CHARACTERS.a) as Character;
    low.head.jaw = LINE_RANGES['head.jaw'][0];
    low.head.chin = LINE_RANGES['head.chin'][0];
    low.eyes.h = LINE_RANGES['eyes.h'][1];
    low.eyes.y = LINE_RANGES['eyes.y'][1];
    low.eyes.lashes = lashes;
    out.push(low);
  }
  return out;
}

/** The L1b eye-range sweep: head cheek/chin/jaw/chinW LINE_RANGES ends x eye w/gap/y/tilt/h/iris/lidW ends x lashes (4096 combos), eye invariants after lineNormalize. */
export function lineEyeRanges(): {combos: number; broken: number; examples: string[]} {
  const headKeys = ['head.cheek', 'head.chin', 'head.jaw', 'head.chinW'] as const;
  const eyeKeys = ['eyes.w', 'eyes.gap', 'eyes.y', 'eyes.tilt', 'eyes.h', 'eyes.iris', 'eyes.lidW'] as const;
  const keys = [...headKeys, ...eyeKeys];
  const examples: string[] = [];
  let combos = 0, broken = 0;
  for (let m = 0; m < 2 ** keys.length; m++) for (const lashes of [true, false]) {
    const c = structuredClone(CHARACTERS.a) as Character;
    keys.forEach((k, i) => {
      const [group, field] = k.split('.') as [keyof Character, string];
      const range = LINE_RANGES[k];
      (c[group] as Record<string, number>)[field] = (m >> i) & 1 ? range[1] : range[0];
    });
    c.eyes.lashes = lashes;
    combos++;
    const vs = lineEyeViolations(lineNormalize(c), LINE_EXPRS);
    if (vs.length) {
      broken++;
      if (examples.length < 5) examples.push(`${JSON.stringify(c.head)} ${JSON.stringify(c.eyes)}: ${vs.map(v => `${v.code}:${v.expression}`).join(',')}`);
    }
  }
  return {combos, broken, examples};
}

/** The L1c feature-range sweep (ADR 0004 L1c): head cheek/chin/jaw/chinW LINE_RANGES ends x eyes h/y/tilt ends x brows thick/dy ends x mouth w/y ends (2048 combos, the rest from character a, lashes true), lineValidate after lineNormalize. */
export function lineFeatureRanges(): {combos: number; broken: number; examples: string[]} {
  const keys = ['head.cheek', 'head.chin', 'head.jaw', 'head.chinW', 'eyes.h', 'eyes.y', 'eyes.tilt', 'brows.thick', 'brows.dy', 'mouth.w', 'mouth.y'] as const;
  const examples: string[] = [];
  let combos = 0, broken = 0;
  for (let m = 0; m < 2 ** keys.length; m++) {
    const c = structuredClone(CHARACTERS.a) as Character;
    keys.forEach((k, i) => {
      const [group, field] = k.split('.') as [keyof Character, string];
      const range = LINE_RANGES[k];
      (c[group] as Record<string, number>)[field] = (m >> i) & 1 ? range[1] : range[0];
    });
    c.eyes.lashes = true;
    combos++;
    const vs = lineValidate(c);
    if (vs.length) {
      broken++;
      if (examples.length < 3) examples.push(`${JSON.stringify(c.head)} ${JSON.stringify({eyes: c.eyes, brows: c.brows, mouth: c.mouth})}: ${vs.map(v => `${v.code}:${v.expression}`).join(',')}`);
    }
  }
  return {combos, broken, examples};
}

async function lineDeterminism(page: Page): Promise<{nodeStable: boolean; chromiumIdentical: boolean; cases: number}> {
  const cases = LINE_PEOPLE.flatMap(([, ch]) => LINE_EXPRS.map(e => ({ch, e})));
  const inNode = JSON.stringify(cases.map(({ch, e}) => lineFragment(ch, e)));
  const nodeStable = inNode === JSON.stringify(cases.map(({ch, e}) => lineFragment(structuredClone(ch), e)));
  const bundle = execFileSync(path.join(import.meta.dirname, '../node_modules/.bin/esbuild'),
    [path.join(import.meta.dirname, '../src/line/index.ts'), '--bundle', '--format=iife', '--global-name=ML', '--platform=browser', '--log-level=error'], {encoding: 'utf8'});
  await page.addScriptTag({content: bundle});
  const inChromium = await page.evaluate(({cs, es}) => JSON.stringify(
    cs.flatMap((c: any) => es.map((e: string) => (window as any).ML.lineFragment(c, e)))),
    {cs: LINE_PEOPLE.map(([, ch]) => ch), es: LINE_EXPRS});
  return {nodeStable, chromiumIdentical: inNode === inChromium, cases: cases.length};
}

function lineMinWidth(): {minStroke: number; minTaper: number; strokes: number; tapers: number; ok: boolean} {
  const frags = LINE_PEOPLE.flatMap(([, ch]) => LINE_EXPRS.map(e => lineFragment(ch, e)));
  // The brow ink outline (1.5) is part of the filled lens, measured as a taper (ADR 0004 D6): strip the brow paths before the stroke minimum, so only open lines and other outlines count.
  const browInk = new RegExp(`<path d="[^"]+" fill="${LINE_INK}" stroke="${LINE_INK}" stroke-width="1.5" stroke-linejoin="round"/>`, 'g');
  const strokes = frags.flatMap(f => [...f.fragment.replace(browInk, '').matchAll(/stroke-width="([0-9.]+)"/g)].map(m => Number(m[1])));
  const widths = frags.flatMap(f => f.tapers.flatMap(t => t.widths));
  const minStroke = Math.min(...strokes), minTaper = Math.min(...widths);
  return {minStroke, minTaper, strokes: strokes.length, tapers: widths.length,
    ok: strokes.length > 0 && widths.length > 0 && minStroke >= MIN_OPEN_W && minTaper >= MIN_OPEN_W};
}

type RasterWindow = Window & {__ras: (box: readonly number[], frag: string, scale: number, background: boolean) => Promise<{w: number; h: number; d: Uint8ClampedArray}>};

async function lineAnchors(page: Page): Promise<Record<string, {declaredTop: number; rasterTop: number | null; ok: boolean; atLeast23: boolean}>> {
  const SC = 4;
  const rows: Record<string, {declaredTop: number; rasterTop: number | null; ok: boolean; atLeast23: boolean}> = {};
  for (const [id, ch] of LINE_PEOPLE) {
    const tops: (number | null)[] = [];
    for (const e of LINE_EXPRS) {
      tops.push(await page.evaluate(async ({box, frag, sc}) => {
        const q = await (window as unknown as RasterWindow).__ras(box, frag, sc, false);
        for (let y = 0; y < q.h; y++) for (let x2 = 0; x2 < q.w; x2++) if (q.d[(y * q.w + x2) * 4 + 3]! > 8) return box[1]! + y / sc;
        return null;
      }, {box: [...BOX], frag: lineFragment(ch, e).fragment, sc: SC}));
    }
    const nums = tops.filter((t): t is number => t !== null);
    const minTop = nums.length === tops.length ? Math.min(...nums) : null;
    const declaredTop = lineFragment(ch, LINE_EXPRS[0]!).top;
    rows[id] = {declaredTop, rasterTop: minTop, ok: minTop !== null && declaredTop <= minTop, atLeast23: declaredTop >= 23};
  }
  return rows;
}

function lineInvariants(): {points: number; bad: number; why: Record<string, string>} {
  const grid = lineGrid();
  let bad = 0;
  const why: Record<string, string> = {};
  for (const c of grid) {
    const vs = lineValidate(c);
    if (vs.length) { bad++; why[JSON.stringify(c.head)] = vs.map(v => `${v.group}/${v.code}`).join(', '); }
  }
  return {points: grid.length, bad, why};
}

function lineSizes(): {bytes: Record<string, number>; ok: boolean} {
  const bytes = Object.fromEntries(LINE_EXPRS.map(e => [e, Buffer.byteLength(lineFragment(CHARACTERS.a, e).fragment, 'utf8')]));
  return {bytes, ok: Object.values(bytes).every(b => b <= FRAGMENT_MAX)};
}

/** The L1c feature-line pixel check (ADR 0004 D6): the colored §5 method on `features: 'lines'` vs `features: false` (the nose, the mouth and the laugh arcs), over a/b/m x 4 expressions x white/dark backgrounds. `controlFaceFill` swaps the face paper for the low-contrast control color (the same 24 cases, expected to miss a floor). */
async function lineFeaturePixels(page: Page, controlFaceFill?: string): Promise<{worst: {id: string; fraction: number}; failing: string[]; edgePixels: number; passingPixels: number; totalFraction: number; cases: number}> {
  const rect = (bg: string): string => `<rect x="${BOX[0]}" y="${BOX[1]}" width="${BOX[2]}" height="${BOX[3]}" fill="${bg}"/>`;
  const pairs = LINE_PEOPLE.flatMap(([id, ch]) => LINE_EXPRS.flatMap(e => (['#ffffff', LINE_DARK_BG] as const).map(bg =>
    ({full: rect(bg) + lineFragment(ch, e, {features: 'lines', controlFaceFill}).fragment, bare: rect(bg) + lineFragment(ch, e, {features: false, controlFaceFill}).fragment, c: `${id}/${bg}`, e}))));
  return page.evaluate(async ({box, pairs, ink, minFraction}) => {
    const lumv = (r: number, g: number, b: number) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const li = lumv(ink[0]!, ink[1]!, ink[2]!); const cr = (r: number, g: number, b: number) => { const l = lumv(r, g, b); return (Math.max(l, li) + 0.05) / (Math.min(l, li) + 0.05); };
    let worst = {id: '', fraction: Infinity}, edgeTotal = 0, passTotal = 0;
    const failing: string[] = [];
    for (const p of pairs) {
      const A = await (window as unknown as RasterWindow).__ras(box, p.full, 1.08, false), B = await (window as unknown as RasterWindow).__ras(box, p.bare, 1.08, false);
      const w = A.w, h = A.h; let pass = 0, edge = 0;
      const isInk = (i: number) => Math.abs(A.d[i]! - ink[0]!) + Math.abs(A.d[i + 1]! - ink[1]!) + Math.abs(A.d[i + 2]! - ink[2]!) < 70 && A.d[i + 3]! > 200;
      for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) {
        const i = (y * w + x) * 4;
        if (!isInk(i)) continue;
        if (Math.abs(A.d[i]! - B.d[i]!) + Math.abs(A.d[i + 1]! - B.d[i + 1]!) + Math.abs(A.d[i + 2]! - B.d[i + 2]!) < 24) continue; // not a feature pixel
        let sees = false, hasOut = false;
        for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [3, 0], [-3, 0], [0, 3], [0, -3], [4, 0], [-4, 0], [0, 4], [0, -4], [2, 2], [-2, -2], [2, -2], [-2, 2]] as const) {
          const j = ((y + dy) * w + x + dx) * 4;
          if (isInk(j)) continue;
          hasOut = true;
          if (cr(A.d[j]!, A.d[j + 1]!, A.d[j + 2]!) >= 3) sees = true;
        }
        if (!hasOut) continue;
        edge++; if (sees) pass++;
      }
      edgeTotal += edge;
      passTotal += pass;
      const frac = edge ? pass / edge : 0;
      const id = `${p.c}/${p.e}`;
      if (frac < worst.fraction) worst = {id, fraction: frac};
      if (frac < minFraction) failing.push(`${id}=${(frac * 100).toFixed(2)}%`);
    }
    return {worst, failing, edgePixels: edgeTotal, passingPixels: passTotal, totalFraction: edgeTotal ? passTotal / edgeTotal : 0, cases: pairs.length};
  }, {box: [...BOX], pairs, ink: [0x22, 0x20, 0x1b], minFraction: FEATURE_MIN_FRACTION});
}

/** The L1c brow-underlay census (ADR 0004 D6): each of the 24 brows (a/b/m x 4 expressions x 2 sides) keeps its same-`d` paper underlay below the eyes. Pixels cannot see the underlay (no hair at L1), so it is counted structurally. */
function lineBrowUnderlay(): {brows: number; underlaid: number} {
  const underRe = new RegExp(`<path d="([^"]+)" fill="${LINE_PAPER}" stroke="${LINE_PAPER}" stroke-width="5.5" stroke-linejoin="round"/>`, 'g');
  const browRe = new RegExp(`<path d="([^"]+)" fill="${LINE_INK}" stroke="${LINE_INK}" stroke-width="1.5" stroke-linejoin="round"/>`, 'g');
  let brows = 0, underlaid = 0;
  for (const [, ch] of LINE_PEOPLE) for (const e of LINE_EXPRS) {
    const {fragment} = lineFragment(ch, e);
    brows += 2;
    const unders = [...fragment.matchAll(underRe)].map(m => ({d: m[1] ?? '', idx: m.index ?? -1}));
    const inks = [...fragment.matchAll(browRe)].map(m => ({d: m[1] ?? '', idx: m.index ?? -1}));
    const eyeIdx = fragment.indexOf(lineEyes(lineNormalize(ch), e).svg);
    underlaid += inks.filter(b => unders.some(u => u.d === b.d && u.idx < eyeIdx && eyeIdx < b.idx)).length;
  }
  return {brows, underlaid};
}

export async function lineSection(page: Page): Promise<{stats: Record<string, unknown>; checks: {criterion: string; pass: boolean; value: string}[]}> {
  const det = await lineDeterminism(page);
  const w = lineMinWidth();
  const rows = await lineAnchors(page);
  const inv = lineInvariants();
  const eye = lineEyeRanges();
  const feat = lineFeatureRanges();
  const pixels = await lineFeaturePixels(page);
  const control = await lineFeaturePixels(page, LINE_CONTROL_FACE);
  const under = lineBrowUnderlay();
  const size = lineSizes();
  return {
    stats: {lineDeterminism: det, lineMinWidth: w, lineAnchors: rows, lineInvariants: inv, lineEyeRanges: eye,
      lineFeatureRanges: feat, lineFeaturePixels: pixels, lineFeaturePixelsControl: control, lineBrowUnderlay: under, lineSizes: size.bytes},
    checks: [
      {criterion: 'Line art determinism', pass: det.nodeStable && det.chromiumIdentical,
        value: `Node twice (one from a clone): ${det.nodeStable}, Node/Chromium: ${det.chromiumIdentical} (${det.cases} fragments)`},
      {criterion: 'Line art minimum width', pass: w.ok,
        value: `strokes >= ${MIN_OPEN_W}: min ${w.minStroke} (${w.strokes}), tapers >= ${MIN_OPEN_W}: min ${w.minTaper} (${w.tapers})`},
      {criterion: 'Line art top anchor', pass: Object.values(rows).every(r => r.ok && r.atLeast23),
        value: Object.entries(rows).map(([id, r]) => `${id}: ${r.declaredTop} / ${r.rasterTop ?? 'empty raster'}`).join(', ')},
      {criterion: 'Line art invariants', pass: inv.bad === 0,
        value: inv.bad ? `${inv.bad}/${inv.points} grid points invalid (${JSON.stringify(inv.why)})` : `${inv.points}/${inv.points} grid points valid`},
      {criterion: 'Line art eye ranges', pass: eye.broken === 0,
        value: eye.broken ? `${eye.broken}/${eye.combos} combos violate (${eye.examples.join(' | ')})` : `${eye.broken}/${eye.combos} combos violate`},
      {criterion: 'Line art feature ranges', pass: feat.broken === 0,
        value: feat.broken ? `${feat.broken}/${feat.combos} combos violate (${feat.examples.join(' | ')})` : `${feat.broken}/${feat.combos} combos violate`},
      judgeLinePixels(pixels, control),
      {criterion: 'Line art brow underlay', pass: under.underlaid === under.brows,
        value: `${under.underlaid}/${under.brows} brows keep a same-d paper underlay below the eyes`},
      {criterion: 'Line art size', pass: size.ok,
        value: `${Object.entries(size.bytes).map(([e, b]) => `${e}: ${b} B`).join(', ')} (fragment <= 10 KB, ADR 0001 D7)`},
    ],
  };
}
