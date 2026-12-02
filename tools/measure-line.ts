// The line-art section of `node tools/measure.ts [--check]` (ADR 0004 D5): determinism (Node twice and
// Chromium), minimum width, top anchors by raster, the invariant grid, and fragment sizes. The page must already
// run the raster helper (`__ras`, installed by tools/measure.ts).
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import type {Page} from 'playwright-chromium';
import {BOX, CHARACTERS, RANGES, type Character} from '../src/index.ts';
import {clamp} from '../src/params.ts';
import {LINE_EXPRS, MIN_OPEN_W, lineEyeViolations, lineFragment, lineNormalize, lineValidate} from '../src/line/index.ts';

const LINE_PEOPLE: ReadonlyArray<readonly [string, Character]> = [['a', CHARACTERS.a], ['b', CHARACTERS.b], ['m', CHARACTERS.m]];
/** One fragment ≤ 10 KB (ADR 0001 D7). */
const FRAGMENT_MAX = 10 * 1024;

/** The L1b invariant grid (ADR 0004 L1b): each head and eye range at its low end, stepped middle and high end (the rest from character a, lashes true and false), plus the narrowest face with the widest eyes and the jawless short-face wide-eye combos. */
export function lineGrid(): Character[] {
  const out: Character[] = [];
  const items: ReadonlyArray<readonly ['head' | 'eyes', string]> = [
    ['head', 'cheek'], ['head', 'chin'], ['head', 'jaw'], ['head', 'chinW'],
    ['eyes', 'w'], ['eyes', 'h'], ['eyes', 'tilt'], ['eyes', 'iris'], ['eyes', 'y'], ['eyes', 'gap'], ['eyes', 'lidW'],
  ];
  for (const [group, field] of items) {
    const range = RANGES[`${group}.${field}` as keyof typeof RANGES];
    const [lo, hi] = range;
    for (const v of [lo, clamp((lo + hi) / 2, range), hi]) for (const lashes of [true, false]) {
      const c = structuredClone(CHARACTERS.a) as Character;
      (c[group] as Record<string, number | boolean>)[field] = v;
      c.eyes.lashes = lashes;
      out.push(c);
    }
  }
  const narrow = structuredClone(CHARACTERS.a) as Character;
  narrow.head.cheek = RANGES['head.cheek'][0];
  narrow.eyes.w = RANGES['eyes.w'][1];
  narrow.eyes.gap = RANGES['eyes.gap'][1];
  out.push(narrow);
  // pr30-round1 M1: a jawless short face with tall low eyes (lashes on and off).
  for (const lashes of [true, false]) {
    const low = structuredClone(CHARACTERS.a) as Character;
    low.head.jaw = RANGES['head.jaw'][0];
    low.head.chin = RANGES['head.chin'][0];
    low.eyes.h = RANGES['eyes.h'][1];
    low.eyes.y = RANGES['eyes.y'][1];
    low.eyes.lashes = lashes;
    out.push(low);
  }
  return out;
}

/** The L1b eye-range sweep: head cheek/chin/jaw/chinW ends x eye w/gap/y/tilt/h/iris/lidW ends x lashes (4096 combos), eye invariants after lineNormalize. */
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
      const range = RANGES[k];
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
  const strokes = frags.flatMap(f => [...f.fragment.matchAll(/stroke-width="([0-9.]+)"/g)].map(m => Number(m[1])));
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

export async function lineSection(page: Page): Promise<{stats: Record<string, unknown>; checks: {criterion: string; pass: boolean; value: string}[]}> {
  const det = await lineDeterminism(page);
  const w = lineMinWidth();
  const rows = await lineAnchors(page);
  const inv = lineInvariants();
  const eye = lineEyeRanges();
  const size = lineSizes();
  return {
    stats: {lineDeterminism: det, lineMinWidth: w, lineAnchors: rows, lineInvariants: inv, lineEyeRanges: eye, lineSizes: size.bytes},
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
      {criterion: 'Line art size', pass: size.ok,
        value: `${Object.entries(size.bytes).map(([e, b]) => `${e}: ${b} B`).join(', ')} (fragment <= 10 KB, ADR 0001 D7)`},
    ],
  };
}
