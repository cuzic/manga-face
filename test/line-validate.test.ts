import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHARACTERS, CX, PRESETS, RANGES} from '../src/index.ts';
import type {Character} from '../src/index.ts';
import {LASH} from '../src/params.ts';
import {LINE_RANGES, lineEyeViolations, lineEyes, lineNormalize, lineTopViolations, lineValidate} from '../src/line/index.ts';
import {lineGrid} from '../tools/measure-line.ts';

test('the head and eye grid (low, stepped middle, high, lashes on and off) + the narrowest face x 4 expressions has no line violations', () => {
  const grid = lineGrid();
  assert.equal(grid.length, 11 * 3 * 2 + 1);
  for (const c of grid) assert.deepEqual(lineValidate(c), [], `${JSON.stringify(c.head)} ${JSON.stringify(c.eyes)}`);
});

test('head.jaw = 0 on character a has no line violations (undrawn mouth geometry is ignored)', () => {
  const c = {...structuredClone(CHARACTERS.a), head: {...CHARACTERS.a.head, jaw: 0}} as Character;
  assert.deepEqual(lineValidate(c), [], JSON.stringify(lineValidate(c)));
});

test('one step outside eyes.w still reports range (range stays for every group)', () => {
  const [, hi, st] = RANGES['eyes.w'];
  const c = {...structuredClone(CHARACTERS.a), eyes: {...CHARACTERS.a.eyes, w: hi + st}} as Character;
  const vs = lineValidate(c);
  assert.ok(vs.some(v => v.group === 'eyes' && v.code === 'range'), JSON.stringify(vs));
});

test('one step above the LINE_RANGES eyes.gap end reports range', () => {
  const [, hi, st] = LINE_RANGES['eyes.gap'];
  const c = {...structuredClone(CHARACTERS.a), eyes: {...CHARACTERS.a.eyes, gap: hi + st}} as Character;
  const vs = lineValidate(c);
  assert.ok(vs.some(v => v.group === 'eyes' && v.code === 'range'), JSON.stringify(vs));
});

test('wide eyes on a narrow face fire eye-outside-face without lineNormalize (the check itself bites)', () => {
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: RANGES['head.cheek'][0]},
    eyes: {...CHARACTERS.a.eyes, w: RANGES['eyes.w'][1], gap: RANGES['eyes.gap'][1]}} as Character;
  const vs = lineEyeViolations(c, ['neutral', 'smile', 'laugh', 'surprise']);
  assert.ok(vs.some(v => v.code === 'eye-outside-face'), JSON.stringify(vs));
  assert.match(vs.find(v => v.code === 'eye-outside-face')?.message ?? '', /^[a-z]+: an eye leaves the face \(/);
});

test('the narrowest-face combo keeps the flick inside its eye box (outer edge past the flick tip)', () => {
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: RANGES['head.cheek'][0]},
    eyes: {...CHARACTERS.a.eyes, w: RANGES['eyes.w'][1], gap: RANGES['eyes.gap'][1]}} as Character;
  const norm = lineNormalize(c);
  const tip = CX + norm.eyes.gap + norm.eyes.w * (PRESETS['surprise']?.eye.wMul ?? 1) + LASH;
  const boxes = lineEyes(norm, 'surprise').boxes;
  assert.ok((boxes[1]?.right ?? 0) > tip, `the flick tip (${tip}) sticks out past the box`);
});

test('eyes crowded to the centre fire eyes-touch (mirrors the public check)', () => {
  const c = {...structuredClone(CHARACTERS.a), eyes: {...CHARACTERS.a.eyes, w: 28, gap: 30}} as Character;
  const vs = lineEyeViolations(c, ['neutral']);
  assert.ok(vs.some(v => v.code === 'eyes-touch'), JSON.stringify(vs));
});

test('one step outside a non-hair range is still reported', () => {
  const [, hi, st] = RANGES['head.cheek'];
  const c = {...structuredClone(CHARACTERS.a), head: {...CHARACTERS.a.head, cheek: hi + st}} as Character;
  const vs = lineValidate(c);
  assert.ok(vs.some(v => v.group === 'head' && v.code === 'range'), JSON.stringify(vs));
});

test('broken hair geometry produces no hair violations (the L1a hair is provisional)', () => {
  const c = {...structuredClone(CHARACTERS.a), hair: {...CHARACTERS.a.hair, highlight: false, template: 'xxx'}} as unknown as Character;
  const vs = lineValidate(c);
  assert.ok(vs.every(v => v.group !== 'hair'), JSON.stringify(vs));
  assert.ok(vs.length === 0, JSON.stringify(vs));
});

test('hair strands/range violations stay (range and strands are kept for every group)', () => {
  const c = {...structuredClone(CHARACTERS.a), hair: {...CHARACTERS.a.hair, strands: 0}} as Character;
  const vs = lineValidate(c);
  assert.ok(vs.some(v => v.group === 'hair' && v.code === 'strands'), JSON.stringify(vs));
  assert.ok(vs.some(v => v.group === 'hair' && v.code === 'range'), JSON.stringify(vs));
});

test('line-top fires below 23 and clears at 23', () => {
  const bad = lineTopViolations(22.9);
  assert.equal(bad.length, 1);
  assert.equal(bad[0]?.group, 'head');
  assert.equal(bad[0]?.code, 'line-top');
  assert.deepEqual(lineTopViolations(23), []);
});

test("a bad palette slot keeps the palette group (skin 'not-a-colour')", () => {
  const c = {...structuredClone(CHARACTERS.a), palette: {...CHARACTERS.a.palette, skin: 'not-a-colour'}};
  const vs = lineValidate(c);
  assert.ok(vs.some(v => v.group === 'palette'), JSON.stringify(vs));
});
