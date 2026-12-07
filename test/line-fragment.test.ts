import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHARACTERS, RANGES, normalize} from '../src/index.ts';
import * as index from '../src/index.ts';
import type {Character} from '../src/index.ts';
import {faceSegs, flatten} from '../src/geometry.ts';
import type {Pt} from '../src/geometry.ts';
import {EAR_W, LINE_GRAY, LINE_INK, LINE_PAPER, MIN_OPEN_W, OUTLINE_W, earsSvg, lineFragment} from '../src/line/index.ts';

const EXPRS = ['neutral', 'smile', 'laugh', 'surprise'];
const PEOPLE: ReadonlyArray<readonly [string, Character]> = [['a', CHARACTERS.a], ['b', CHARACTERS.b], ['m', CHARACTERS.m]];

test('line art uses only the three line colors, and the same input gives the same string', () => {
  for (const [id, ch] of PEOPLE) for (const e of EXPRS) {
    const {fragment} = lineFragment(ch, e);
    const vals = [...fragment.matchAll(/(?:fill|stroke|stop-color)="([^"]+)"/g)].map(m => m[1] ?? '');
    assert.ok(vals.length > 0, `${id}/${e}`);
    for (const v of vals) {
      const low = v.toLowerCase();
      assert.ok([LINE_INK, LINE_PAPER, LINE_GRAY].includes(low) || low === 'none' || /^url\(#.+\)$/.test(v), `${id}/${e}: ${v}`);
    }
    assert.equal(lineFragment(structuredClone(ch), e).fragment, fragment, `${id}/${e}`);
  }
});

test('the face, ears, neck, body and temporary hair are paper-backed (no transparent or none fill)', () => {
  for (const [id, ch] of PEOPLE) {
    const {fragment} = lineFragment(ch, 'neutral');
    // 6 base shapes + 2 eye openings + 6 highlights (big, small and dot per eye) + 2 brow underlays
    assert.equal((fragment.match(/fill="#ffffff"/g) ?? []).length, 16, id);
    assert.equal((fragment.match(/fill="none"/g) ?? []).length, 2, `${id}: the collar and the nose are open lines`);
    assert.doesNotMatch(fragment, /transparent|fill-opacity/, id);
  }
});

test('the tapers are the ear lines and the named eye, brow and mouth tapers, all widths at or above the minimum', () => {
  const {tapers} = lineFragment(CHARACTERS.a, 'neutral');
  assert.deepEqual(tapers.map(t => t.part), ['ear-inner-left', 'ear-inner-right',
    'eye-left-lower', 'eye-left-double', 'eye-left-lid', 'eye-left-flick',
    'eye-right-lower', 'eye-right-double', 'eye-right-lid', 'eye-right-flick',
    'brow-left', 'brow-right', 'mouth']);
  const {tapers: laugh} = lineFragment(CHARACTERS.a, 'laugh');
  assert.deepEqual(laugh.map(t => t.part), ['ear-inner-left', 'ear-inner-right', 'eye-left-closed', 'eye-right-closed', 'brow-left', 'brow-right']);
  const {tapers: mature} = lineFragment(CHARACTERS.m, 'neutral');
  assert.ok(!mature.some(t => t.part.endsWith('flick')), 'mature has no lashes, so no flick taper');
  for (const [id, ch] of PEOPLE) for (const e of EXPRS) {
    for (const t of lineFragment(ch, e).tapers) {
      assert.equal(t.widths.length, 10, `${id}/${e}/${t.part}`);
      assert.ok(t.widths.every(w => w >= MIN_OPEN_W), `${id}/${e}/${t.part}: ${JSON.stringify(t.widths)}`);
    }
  }
});

test('the declared top clears the hair apex and the stage limit', () => {
  for (const [id, ch] of PEOPLE) {
    const {top} = lineFragment(ch, 'neutral');
    assert.equal(top, 31.4, id);
    assert.ok(top >= 23, id);
  }
});

test('mirror wraps the fragment, and an unknown expression throws', () => {
  const mirrored = lineFragment({...CHARACTERS.a, mirror: true}, 'neutral').fragment;
  assert.ok(mirrored.startsWith('<g transform="translate(300 0) scale(-1 1)">'), mirrored.slice(0, 60));
  assert.ok(mirrored.endsWith('</g>'));
  assert.ok(lineFragment(CHARACTERS.b, 'neutral').fragment.startsWith('<g transform='), 'character b is mirrored');
  assert.ok(!lineFragment(CHARACTERS.a, 'neutral').fragment.includes('<g transform='), 'character a is not wrapped');
  assert.throws(() => lineFragment(CHARACTERS.a, 'nope'), /unknown expression nope/);
});

test('the public entry does not export the line renderer (ADR 0004 D5)', () => {
  assert.ok(!('lineFragment' in index));
  assert.ok(!('lineValidate' in index));
});

/** Ray-cast point-in-polygon (the flattened face polyline is implicitly closed). */
const insidePoly = (poly: Pt[], p: Pt): boolean => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (!a || !b) continue;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};

/** Shortest distance from a point to a segment (Math.sqrt only). */
const distToSeg = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  const qx = p[0] - (a[0] + dx * t), qy = p[1] - (a[1] + dy * t);
  return Math.sqrt(qx * qx + qy * qy);
};

/** Shortest distance from a point to a closed polyline (Math.sqrt only). */
const distToPoly = (p: Pt, poly: Pt[]): number => {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (!a || !b) continue;
    best = Math.min(best, distToSeg(p, a, b));
  }
  return best;
};

/** 98 points exactly on the ellipse (two y-scanned halves, Math.sqrt only). */
const ellipsePoly = (cx: number, cy: number, rx: number, ry: number): Pt[] => {
  const pts: Pt[] = [];
  const M = 48;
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

/** The taper vertices from an emitted `M…l…Z` path (the first pair is absolute, the rest are relative; accumulated in integer tenths). */
const taperPoints = (d: string): Pt[] => {
  const tenths = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(v => Math.round(Number(v) * 10));
  const pts: Pt[] = [];
  let ax = 0, ay = 0;
  for (let i = 0; i + 1 < tenths.length; i += 2) {
    if (i === 0) { ax = tenths[0] ?? 0; ay = tenths[1] ?? 0; }
    else { ax += tenths[i] ?? 0; ay += tenths[i + 1] ?? 0; }
    pts.push([ax / 10, ay / 10]);
  }
  return pts;
};

test('every inner-ear-line point clears the face stroke (outside) and the ear stroke (inside) by 0.8', () => {
  const [cheekLo, cheekHi] = RANGES['head.cheek'];
  const [jawLo, jawHi] = RANGES['head.jaw'];
  const ends: ReadonlyArray<readonly [string, Character]> = [
    [`cheek=${cheekLo}`, {...structuredClone(CHARACTERS.a), head: {...CHARACTERS.a.head, cheek: cheekLo}} as Character],
    [`cheek=${cheekHi}`, {...structuredClone(CHARACTERS.a), head: {...CHARACTERS.a.head, cheek: cheekHi}} as Character],
    [`jaw=${jawLo}`, {...structuredClone(CHARACTERS.a), head: {...CHARACTERS.a.head, jaw: jawLo}} as Character],
    [`jaw=${jawHi}`, {...structuredClone(CHARACTERS.a), head: {...CHARACTERS.a.head, jaw: jawHi}} as Character],
  ];
  for (const [id, ch] of [...PEOPLE, ...ends]) {
    const head = normalize(structuredClone(ch)).head;
    const {svg} = earsSvg(head);
    const ellipses = [...svg.matchAll(/<ellipse cx="(-?[\d.]+)" cy="(-?[\d.]+)" rx="([\d.]+)" ry="([\d.]+)"/g)];
    const ds = [...svg.matchAll(/<path d="([^"]+)"/g)].map(m => m[1] ?? '');
    assert.equal(ellipses.length, 2, `${id}: two ear ellipses`);
    assert.equal(ds.length, 2, `${id}: two inner ear lines`);
    const facePoly = flatten(faceSegs(head), 40);
    for (let ear = 0; ear < 2; ear++) {
      const tag = `${id}/${ear === 0 ? 'left' : 'right'}`;
      const g = ellipses[ear];
      const cx = Number(g?.[1]), cy = Number(g?.[2]), rx = Number(g?.[3]), ry = Number(g?.[4]);
      const earPoly = ellipsePoly(cx, cy, rx, ry);
      const pts = taperPoints(ds[ear] ?? '');
      assert.ok(pts.length > 0, tag);
      let worstFace = Infinity, worstEar = Infinity;
      for (const p of pts) {
        const faceClear = insidePoly(facePoly, p) ? -distToPoly(p, facePoly) : distToPoly(p, facePoly);
        const earClear = insidePoly(earPoly, p) ? distToPoly(p, earPoly) : -distToPoly(p, earPoly);
        worstFace = Math.min(worstFace, faceClear);
        worstEar = Math.min(worstEar, earClear);
      }
      assert.ok(worstFace >= OUTLINE_W / 2 + 0.8,
        `${tag}: worst face clearance ${worstFace.toFixed(2)} < ${(OUTLINE_W / 2 + 0.8).toFixed(1)}`);
      assert.ok(worstEar >= EAR_W / 2 + 0.8,
        `${tag}: worst ear clearance ${worstEar.toFixed(2)} < ${(EAR_W / 2 + 0.8).toFixed(1)}`);
    }
  }
});
