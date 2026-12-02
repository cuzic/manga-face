import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHARACTERS, CX} from '../src/index.ts';
import type {Character} from '../src/index.ts';
import {resolveEye} from '../src/eyes.ts';
import {LINE_GRAY, LINE_INK, LINE_PAPER, lineEye, lineEyes, lineFragment, lineNormalize} from '../src/line/index.ts';

const EXPRS = ['neutral', 'smile', 'laugh', 'surprise'];
const PEOPLE: ReadonlyArray<readonly [string, Character]> = [['a', CHARACTERS.a], ['b', CHARACTERS.b], ['m', CHARACTERS.m]];

/** Ink ellipses of both eyes: outer, pupil, outer, pupil (draw order). */
const inkEllipses = (svg: string): {cx: number; cy: number; rx: number; ry: number}[] =>
  [...svg.matchAll(/<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="([\d.]+)" ry="([\d.]+)" fill="#22201b"/g)]
    .map(m => ({cx: Number(m[1]), cy: Number(m[2]), rx: Number(m[3]), ry: Number(m[4])}));

test('line eyes use only the three line colors', () => {
  for (const [id, ch] of PEOPLE) for (const e of EXPRS) {
    const colors = [...lineEyes(lineNormalize(ch), e).svg.matchAll(/#[0-9a-f]{6}/gi)].map(m => (m[0] ?? '').toLowerCase());
    assert.ok(colors.length > 0, `${id}/${e}`);
    for (const c of colors) assert.ok([LINE_INK, LINE_PAPER, LINE_GRAY].includes(c), `${id}/${e}: ${c}`);
  }
});

test('open eyes show the gray iris layer; the closed laugh eye draws no iris or opening', () => {
  for (const [id, ch] of PEOPLE) {
    const c = lineNormalize(ch);
    for (const e of ['neutral', 'smile', 'surprise']) {
      assert.ok(lineEyes(c, e).svg.includes(LINE_GRAY), `${id}/${e}`);
    }
    const laugh = lineEyes(c, 'laugh').svg;
    assert.ok(!laugh.includes(LINE_GRAY), `${id}/laugh`);
    assert.ok(!laugh.includes('<ellipse'), `${id}/laugh draws no iris`);
    assert.ok(!laugh.includes('clipPath'), `${id}/laugh draws no opening`);
  }
});

test("smile lowers the pupils below neutral (LINE_EYE_OVERRIDES lookY 3)", () => {
  for (const [id, ch] of PEOPLE) {
    const c = lineNormalize(ch);
    const neutral = inkEllipses(lineEyes(c, 'neutral').svg).filter((_, i) => i % 2 === 1);
    const smile = inkEllipses(lineEyes(c, 'smile').svg).filter((_, i) => i % 2 === 1);
    assert.equal(neutral.length, 2, id);
    assert.equal(smile.length, 2, id);
    // The squint alone lowers the pupil by ~0.3; the lookY 3 override makes it ~3.3. A bare "below" would pass without the override.
    neutral.forEach((p, i) => {
      const d = (smile[i]?.cy ?? 0) - p.cy;
      assert.ok(d > 2, `${id}/eye${i}: smile pupil only ${d} below neutral`);
    });
  }
});

test('surprise shrinks the iris below neutral', () => {
  for (const [id, ch] of PEOPLE) {
    const c = lineNormalize(ch);
    const neutral = inkEllipses(lineEyes(c, 'neutral').svg).filter((_, i) => i % 2 === 0);
    const surprise = inkEllipses(lineEyes(c, 'surprise').svg).filter((_, i) => i % 2 === 0);
    assert.equal(neutral.length, 2, id);
    assert.equal(surprise.length, 2, id);
    neutral.forEach((o, i) => assert.ok((surprise[i]?.rx ?? 99) < o.rx, `${id}/eye${i}: surprise ${surprise[i]?.rx} >= neutral ${o.rx}`));
  }
});

test('without lashes there is no flick taper and the outer box edge moves inward', () => {
  const plain = {...structuredClone(CHARACTERS.a), eyes: {...CHARACTERS.a.eyes, lashes: true}};
  const bare = {...structuredClone(CHARACTERS.a), eyes: {...CHARACTERS.a.eyes, lashes: false}};
  for (const e of ['neutral', 'smile', 'surprise']) {
    const withLash = lineEyes(plain, e), without = lineEyes(bare, e);
    assert.ok(withLash.tapers.some(t => t.part.endsWith('flick')), e);
    assert.ok(!without.tapers.some(t => t.part.endsWith('flick')), e);
    assert.ok((without.boxes[1]?.right ?? 99) < (withLash.boxes[1]?.right ?? 0), `${e}/right`);
    assert.ok((without.boxes[0]?.left ?? 0) > (withLash.boxes[0]?.left ?? 99), `${e}/left`);
  }
});

test('the two eyes mirror each other about CX within 0.1', () => {
  for (const [id, ch] of PEOPLE) {
    const c = lineNormalize(ch);
    for (const e of EXPRS) {
      const [l, r] = lineEyes(c, e).boxes;
      assert.ok(l && r, `${id}/${e}`);
      assert.ok(Math.abs((l.left + r.right) / 2 - CX) <= 0.1, `${id}/${e}: ${l.left} vs ${r.right}`);
      assert.ok(Math.abs((l.right + r.left) / 2 - CX) <= 0.1, `${id}/${e}: ${l.right} vs ${r.left}`);
      assert.ok(Math.abs(l.top - r.top) <= 0.1 && Math.abs(l.bottom - r.bottom) <= 0.1, `${id}/${e}`);
    }
  }
});

test('the L3 eye kinds throw with an L3 pointer', () => {
  const c = lineNormalize(CHARACTERS.a);
  for (const kind of ['arcDown', 'cross', 'dot'] as const) {
    const e = resolveEye(c.eyes, {kind});
    assert.throws(() => lineEye(e, 1, CX + c.eyes.gap, 160, 'er'), /drawn at L3/, kind);
  }
});

test('the expression changes the eyes (L1a drew the same fragment for every expression)', () => {
  const frags = EXPRS.map(e => lineFragment(CHARACTERS.a, e).fragment);
  assert.equal(new Set(frags).size, EXPRS.length);
});
