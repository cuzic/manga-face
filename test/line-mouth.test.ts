import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHARACTERS, CX, CY, PRESETS} from '../src/index.ts';
import type {Character} from '../src/index.ts';
import {faceHalfWidth, faceSegs, flatten} from '../src/geometry.ts';
import {LINE_EXPRS, LINE_GRAY, LINE_INK, LINE_PAPER, LINE_RANGES, lineFragment, lineMouth, lineNormalize, lineValidate} from '../src/line/index.ts';

const PEOPLE: ReadonlyArray<readonly [string, Character]> = [['a', CHARACTERS.a], ['b', CHARACTERS.b], ['m', CHARACTERS.m]];

test('issue #26: head.jaw = 0 on character a reports only the head.jaw range, and normalizing to the jaw low end fits the drawn mouth in the face', () => {
  const c = {...structuredClone(CHARACTERS.a), head: {...CHARACTERS.a.head, jaw: 0}} as Character;
  // (a) lineValidate reports the head.jaw range only (no mouth violations).
  assert.deepEqual(lineValidate(c), [{group: 'head', code: 'range', message: 'head.jaw=0 is outside 0.25..1'}]);
  // (b) lineNormalize lifts the jaw to the Q1 low end, and the drawn mouth box (not a hand-written box)
  // fits in CX +/- (faceHalfWidth - 6) on all 4 expressions.
  const norm = lineNormalize(c);
  assert.equal(norm.head.jaw, LINE_RANGES['head.jaw'][0]);
  assert.equal(norm.head.jaw, 0.25);
  const face = flatten(faceSegs(norm.head));
  for (const e of LINE_EXPRS) {
    const mo = lineMouth(PRESETS[e]!.mouth, norm.mouth.w, CY + norm.mouth.y, 'mo');
    const hw = faceHalfWidth(face, CY + norm.mouth.y);
    assert.ok(mo.left >= CX - hw + 6 && mo.right <= CX + hw - 6, `${e}: [${mo.left}, ${mo.right}] vs CX +/- ${hw - 6}`);
  }
});

test('neutral draws one unfilled mouth taper', () => {
  const c = lineNormalize(CHARACTERS.a);
  const mo = lineMouth(PRESETS['neutral']!.mouth, c.mouth.w, CY + c.mouth.y, 'mo');
  assert.equal(mo.tapers.length, 1);
  assert.equal(mo.tapers[0]?.part, 'mouth');
  assert.ok(!mo.svg.includes('stroke'), mo.svg);
  assert.ok(mo.svg.includes(`fill="${LINE_INK}"`), mo.svg);
});

test('the smile mouth sags in the middle (the bottom sits near the centre, the top near the ends)', () => {
  const c = lineNormalize(CHARACTERS.a);
  const y = CY + c.mouth.y;
  const mo = lineMouth(PRESETS['smile']!.mouth, c.mouth.w, y, 'mo');
  const w = c.mouth.w * (PRESETS['smile']!.mouth.wMul ?? 1), h = w / 2;
  const near = (pts: readonly (readonly [number, number])[], yBand: readonly [number, number]) =>
    pts.filter(([, py]) => py >= yBand[0] && py <= yBand[1]);
  const topRow = near(mo.points, [mo.top, mo.top + 2]);
  const bottomRow = near(mo.points, [mo.bottom - 2, mo.bottom]);
  assert.ok(topRow.length > 0 && bottomRow.length > 0);
  for (const [px] of topRow) assert.ok(Math.abs(px - CX) > h * 0.5, `top point ${px} is not near an end`);
  for (const [px] of bottomRow) assert.ok(Math.abs(px - CX) < h * 0.5, `bottom point ${px} is not near the centre`);
  assert.ok(mo.bottom > y, 'the smile bottom stays below the mouth line');
});

test('laugh fills the open mouth in ink with a clipped gray tongue', () => {
  const c = lineNormalize(CHARACTERS.a);
  const y = CY + c.mouth.y;
  const mo = lineMouth(PRESETS['laugh']!.mouth, c.mouth.w, y, 'mo');
  assert.ok(mo.svg.includes('<clipPath id="mo">'), mo.svg);
  assert.ok(mo.svg.includes(`fill="${LINE_INK}"`), mo.svg);
  assert.ok(mo.svg.includes(`cy="${y + 23}"`), mo.svg);
  assert.ok(mo.svg.includes(`fill="${LINE_GRAY}"`), mo.svg);
  assert.equal(mo.tapers.length, 0);
});

test('the open mouth box grows the drawn curves by half the outline (not the colored hand box)', () => {
  const c = lineNormalize(CHARACTERS.a);
  const y = CY + c.mouth.y;
  const mo = lineMouth(PRESETS['laugh']!.mouth, c.mouth.w, y, 'mo');
  // Drawn: the top edge at y-6 and the bottom point at y+24, grown by 1.8. The colored hand box says y-8 / y+26.
  assert.ok(Math.abs(mo.top - (y - 7.8)) <= 0.15, `top ${mo.top}`);
  assert.ok(Math.abs(mo.bottom - (y + 25.8)) <= 0.15, `bottom ${mo.bottom}`);
});

test('surprise draws a closed ink ellipse with an ink outline', () => {
  const c = lineNormalize(CHARACTERS.a);
  const mo = lineMouth(PRESETS['surprise']!.mouth, c.mouth.w, CY + c.mouth.y, 'mo');
  const d = [...mo.svg.matchAll(/<path d="([^"]+)" fill=/g)].map(m => m[1] ?? '');
  assert.equal(d.length, 1);
  assert.ok((d[0] ?? '').includes('a') && (d[0] ?? '').endsWith('Z'), d[0] ?? 'no path');
  assert.ok(mo.svg.includes(`stroke="${LINE_INK}"`), mo.svg);
  assert.equal(mo.tapers.length, 0);
});

test('line fragments use only the three line colors and no opacity', () => {
  for (const [id, ch] of PEOPLE) for (const e of LINE_EXPRS) {
    const {fragment} = lineFragment(ch, e);
    const colors = [...fragment.matchAll(/#[0-9a-f]{6}/gi)].map(m => (m[0] ?? '').toLowerCase());
    for (const c of colors) assert.ok([LINE_INK, LINE_PAPER, LINE_GRAY].includes(c), `${id}/${e}: ${c}`);
    assert.doesNotMatch(fragment, /opacity/, `${id}/${e}`);
  }
});

test('the L3 mouth kinds throw with an L3 pointer', () => {
  const c = lineNormalize(CHARACTERS.a);
  for (const kind of ['frown', 'wave', 'omega', 'grit', 'tri'] as const) {
    assert.throws(() => lineMouth({kind}, c.mouth.w, CY + c.mouth.y, 'mo'), /drawn at L3/, kind);
  }
});

test('the cheeks draw 6 slashes on smile and laugh, none on neutral and surprise', () => {
  for (const [id, ch] of PEOPLE) {
    for (const e of ['smile', 'laugh']) {
      assert.equal((lineFragment(ch, e).fragment.match(/l6 -10/g) ?? []).length, 6, `${id}/${e}`);
    }
    for (const e of ['neutral', 'surprise']) {
      assert.equal((lineFragment(ch, e).fragment.match(/l6 -10/g) ?? []).length, 0, `${id}/${e}`);
    }
  }
  const {fragment, tapers} = lineFragment(CHARACTERS.a, 'smile', {features: 'lines'});
  assert.equal((fragment.match(/l6 -10/g) ?? []).length, 0, 'lines mode leaves out the blush');
  assert.ok(!lineFragment(CHARACTERS.a, 'smile', {features: false}).fragment.includes('l6 -10'), 'features false leaves out the blush');
  assert.ok(tapers.length > 0);
});

test('layers read eyes, brow underlay, brow, nose, mouth, blush', () => {
  const {fragment} = lineFragment(CHARACTERS.a, 'smile');
  const iEye = fragment.indexOf('<clipPath id="el">');
  const iUnder = fragment.indexOf(`stroke="${LINE_PAPER}"`);
  const iBrow = fragment.indexOf(`fill="${LINE_INK}"`, iUnder);
  const iNose = fragment.indexOf('stroke-width="3.2"');
  const iMouth = fragment.indexOf(`fill="${LINE_INK}"`, iNose);
  const iBlush = fragment.indexOf('l6 -10');
  assert.ok(iEye >= 0 && iUnder > iEye && iBrow > iUnder && iNose > iBrow && iMouth > iNose && iBlush > iMouth,
    `${iEye} ${iUnder} ${iBrow} ${iNose} ${iMouth} ${iBlush}`);
});

test("the laugh arcs stay in lines mode while the open eyes leave (ADR 0004 D6's line features)", () => {
  const laugh = lineFragment(CHARACTERS.a, 'laugh', {features: 'lines'});
  assert.ok(laugh.tapers.some(t => t.part === 'eye-left-closed'), JSON.stringify(laugh.tapers.map(t => t.part)));
  const smile = lineFragment(CHARACTERS.a, 'smile', {features: 'lines'});
  assert.ok(!smile.tapers.some(t => t.part.startsWith('eye-')), JSON.stringify(smile.tapers.map(t => t.part)));
  assert.ok(smile.fragment.includes('stroke-width="3.2"'), 'the nose stays in lines mode');
  assert.ok(smile.tapers.some(t => t.part === 'mouth'), 'the mouth stays in lines mode');
  const bare = lineFragment(CHARACTERS.a, 'smile', {features: false});
  assert.ok(!bare.tapers.some(t => t.part.startsWith('eye-') || t.part.startsWith('brow-') || t.part === 'mouth'),
    JSON.stringify(bare.tapers.map(t => t.part)));
  assert.ok(!bare.fragment.includes('stroke-width="3.2"'), 'features false leaves out the nose');
});
