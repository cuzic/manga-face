import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHARACTERS, normalize} from '../src/index.ts';
import * as index from '../src/index.ts';
import type {Character} from '../src/index.ts';
import {faceSegs, flatten} from '../src/geometry.ts';
import type {Pt} from '../src/geometry.ts';
import {LINE_GRAY, LINE_INK, LINE_PAPER, MIN_OPEN_W, earsSvg, lineFragment} from '../src/line/index.ts';

const EXPRS = ['neutral', 'smile', 'laugh', 'surprise'];
const PEOPLE: ReadonlyArray<readonly [string, Character]> = [['a', CHARACTERS.a], ['b', CHARACTERS.b], ['m', CHARACTERS.m]];

test('line art uses only the three line colors, and the same input gives the same string', () => {
  for (const [id, ch] of PEOPLE) for (const e of EXPRS) {
    const {fragment} = lineFragment(ch, e);
    const colors = [...fragment.matchAll(/#[0-9a-f]{6}/gi)].map(m => (m[0] ?? '').toLowerCase());
    assert.ok(colors.length > 0, `${id}/${e}`);
    for (const c of colors) assert.ok([LINE_INK, LINE_PAPER, LINE_GRAY].includes(c), `${id}/${e}: ${c}`);
    assert.equal(lineFragment(structuredClone(ch), e).fragment, fragment, `${id}/${e}`);
  }
});

test('the face, ears, neck, body and temporary hair are paper-backed (no transparent or none fill)', () => {
  for (const [id, ch] of PEOPLE) {
    const {fragment} = lineFragment(ch, 'neutral');
    assert.equal((fragment.match(/fill="#ffffff"/g) ?? []).length, 6, id);
    assert.equal((fragment.match(/fill="none"/g) ?? []).length, 1, `${id}: only the collar is an open line`);
    assert.doesNotMatch(fragment, /transparent|fill-opacity/, id);
  }
});

test('the tapers are the two inner ear lines, all widths at or above the minimum', () => {
  const {tapers} = lineFragment(CHARACTERS.a, 'neutral');
  assert.deepEqual(tapers.map(t => t.part), ['ear-inner-left', 'ear-inner-right']);
  for (const t of tapers) {
    assert.equal(t.widths.length, 10, t.part);
    assert.ok(t.widths.every(w => w >= MIN_OPEN_W), `${t.part}: ${JSON.stringify(t.widths)}`);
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

test('the inner ear lines sit on the visible outer half (a majority of taper points outside the face)', () => {
  for (const [id, ch] of PEOPLE) {
    const head = normalize(structuredClone(ch)).head;
    const ds = [...earsSvg(head).svg.matchAll(/<path d="([^"]+)"/g)].map(m => m[1] ?? '');
    assert.equal(ds.length, 2, `${id}: two inner ear lines`);
    const poly = flatten(faceSegs(head));
    for (const [ear, d] of ds.map((v, i) => [i === 0 ? 'left' : 'right', v] as const)) {
      const nums = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
      const pts: Pt[] = [];
      for (let i = 0; i + 1 < nums.length; i += 2) {
        const x = nums[i], y = nums[i + 1];
        if (x === undefined || y === undefined) continue;
        pts.push([x, y]);
      }
      assert.ok(pts.length > 0, `${id}/${ear}`);
      const outside = pts.filter(p => !insidePoly(poly, p)).length;
      assert.ok(outside > pts.length / 2, `${id}/${ear}: ${outside}/${pts.length} taper points outside the face`);
    }
  }
});
