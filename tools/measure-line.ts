// The line-art section of `node tools/measure.ts [--check]` (ADR 0004 D5): determinism (Node twice and
// Chromium), minimum width, top anchors by raster, the invariant grid, and fragment sizes. The page must already
// run the raster helper (`__ras`, installed by tools/measure.ts).
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import type {Page} from 'playwright-chromium';
import {BOX, CHARACTERS, RANGES, type Character} from '../src/index.ts';
import {clamp} from '../src/params.ts';
import {MIN_OPEN_W, lineFragment, lineValidate} from '../src/line/index.ts';

const LINE_EXPRS = ['neutral', 'smile', 'laugh', 'surprise'];
const LINE_PEOPLE: ReadonlyArray<readonly [string, Character]> = [['a', CHARACTERS.a], ['b', CHARACTERS.b], ['m', CHARACTERS.m]];
/** One fragment ≤ 10 KB (ADR 0001 D7). */
const FRAGMENT_MAX = 10 * 1024;

/** The L1a invariant grid: each head range at its low end, stepped middle and high end, the rest from character a. */
export function lineGrid(): Character[] {
  const out: Character[] = [];
  for (const field of ['cheek', 'chin', 'jaw', 'chinW'] as const) {
    const range = RANGES[`head.${field}`];
    const [lo, hi] = range;
    for (const v of [lo, clamp((lo + hi) / 2, range), hi]) {
      const c = structuredClone(CHARACTERS.a);
      c.head[field] = v;
      out.push(c);
    }
  }
  return out;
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
  const size = lineSizes();
  return {
    stats: {lineDeterminism: det, lineMinWidth: w, lineAnchors: rows, lineInvariants: inv, lineSizes: size.bytes},
    checks: [
      {criterion: 'Line art determinism', pass: det.nodeStable && det.chromiumIdentical,
        value: `Node twice (one from a clone): ${det.nodeStable}, Node/Chromium: ${det.chromiumIdentical} (${det.cases} fragments)`},
      {criterion: 'Line art minimum width', pass: w.ok,
        value: `strokes >= ${MIN_OPEN_W}: min ${w.minStroke} (${w.strokes}), tapers >= ${MIN_OPEN_W}: min ${w.minTaper} (${w.tapers})`},
      {criterion: 'Line art top anchor', pass: Object.values(rows).every(r => r.ok && r.atLeast23),
        value: Object.entries(rows).map(([id, r]) => `${id}: ${r.declaredTop} / ${r.rasterTop ?? 'empty raster'}`).join(', ')},
      {criterion: 'Line art invariants', pass: inv.bad === 0,
        value: inv.bad ? `${inv.bad}/${inv.points} grid points invalid (${JSON.stringify(inv.why)})` : `${inv.points}/${inv.points} grid points valid`},
      {criterion: 'Line art size', pass: size.ok,
        value: `${Object.entries(size.bytes).map(([e, b]) => `${e}: ${b} B`).join(', ')} (fragment <= 10 KB, ADR 0001 D7)`},
    ],
  };
}
