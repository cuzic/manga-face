import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHARACTERS, CX, CY, PRESETS, RANGES} from '../src/index.ts';
import type {Character} from '../src/index.ts';
import {faceHalfWidth, faceSegs, flatten} from '../src/geometry.ts';
import type {Pt} from '../src/geometry.ts';
import {LASH} from '../src/params.ts';
import {LINE_RANGES, eyeOutsideFace, eyesTouch, lineBrowViolations, lineEyeViolations, lineEyes, lineMouthViolations, lineNormalize, lineTopViolations, lineValidate} from '../src/line/index.ts';
import type {LineEyeBox} from '../src/line/index.ts';
import {lineGrid} from '../tools/measure-line.ts';

test('the head and eye grid (low, stepped middle, high, lashes on and off) + the narrowest face + low-jaw short-face wide-eye combos x 4 expressions has no line violations', () => {
  const grid = lineGrid();
  assert.equal(grid.length, 11 * 3 * 2 + 1 + 2);
  for (const c of grid) assert.deepEqual(lineValidate(c), [], `${JSON.stringify(c.head)} ${JSON.stringify(c.eyes)}`);
});

test('pr30-round2 m1: lineNormalize leaves the built-in eyes untouched', () => {
  for (const [id, ch] of Object.entries(CHARACTERS)) {
    assert.deepEqual(lineNormalize(structuredClone(ch)).eyes, ch.eyes, id);
  }
});

test('pr30-round3 m1: with the M1 jaw low end (0.45) the old y-moving combo fits untouched (y-before-h kept but untriggered)', () => {
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 74, chin: 90, jaw: 0.45, chinW: 0},
    eyes: {...CHARACTERS.a.eyes, w: 18, h: 26, tilt: -8, iris: 0.6, y: 28, gap: 36, lashes: true, lidW: 4.5}} as Character;
  const norm = lineNormalize(structuredClone(c));
  assert.equal(norm.eyes.h, 26);
  assert.equal(norm.eyes.y, 28);
  assert.deepEqual(lineValidate(structuredClone(c)), []);
});

test('pr30-round1 M1: the repro combo fires without normalize and clears with it', () => {
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 74, chin: 90, jaw: 0.65, chinW: 16},
    eyes: {...CHARACTERS.a.eyes, w: 18, h: 26, tilt: 3, iris: 0.8, y: 28, gap: 48, lashes: false, lidW: 5.5}} as Character;
  const face = flatten(faceSegs(c.head));
  const fired = ['neutral', 'smile', 'laugh', 'surprise'].filter(expression =>
    lineEyes(c, expression).points.some(pts => eyeOutsideFace(face, pts) !== null));
  assert.ok(fired.length > 0, 'eyeOutsideFace stays silent on the repro combo');
  assert.deepEqual(lineValidate(c), [], JSON.stringify(lineValidate(c)));
});

test('eye-outside-face clears exactly at the limit and fires 0.1 past it (pr30-round1 m2)', () => {
  const c = CHARACTERS.a;
  const face = flatten(faceSegs(c.head));
  const y0 = CY + c.eyes.y;
  const limit = faceHalfWidth(face, y0) - 4;
  const at = (far: number): Pt[] => [[CX + far, y0]];
  assert.equal(eyeOutsideFace(face, at(limit)), null);
  const v = eyeOutsideFace(face, at(limit + 0.1));
  assert.ok(v !== null && v.y === y0, JSON.stringify(v));
  const w = eyeOutsideFace(face, [[CX + 1, y0], [CX + limit + 0.5, y0]]);
  assert.ok(w !== null && w.far > limit + 0.1, `the worst point is not reported: ${JSON.stringify(w)}`);
});

test('head.jaw = 0 on character a reports only the head.jaw range (issue #26; the line jaw starts at 0.45)', () => {
  const c = {...structuredClone(CHARACTERS.a), head: {...CHARACTERS.a.head, jaw: 0}} as Character;
  assert.deepEqual(lineValidate(c), [{group: 'head', code: 'range', message: 'head.jaw=0 is outside 0.45..1'}]);
});

test('LINE_RANGES is the public RANGES with only the head.jaw low end raised to 0.45 (the M1 sweep minimum)', () => {
  for (const key of Object.keys(RANGES) as (keyof typeof RANGES)[]) {
    if (key === 'head.jaw') assert.deepEqual(LINE_RANGES[key], [0.45, 1, 0.05]);
    else assert.deepEqual(LINE_RANGES[key], RANGES[key], key);
  }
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

test('eyes-touch fires when an inner edge crosses CX even with 4+ between the edges (pr30-round1 n1)', () => {
  const left: LineEyeBox = {top: 150, bottom: 170, left: CX - 49, right: CX + 9};
  const right: LineEyeBox = {top: 150, bottom: 170, left: CX + 13, right: CX + 40};
  assert.equal(eyesTouch(left, right), true);
  assert.equal(eyesTouch({...left, right: CX - 5}, {...right, left: CX + 5}), false);
});

test('eyes-touch fires when the right inner edge crosses CX even with 4+ between the edges (pr30-round2 n1)', () => {
  const left: LineEyeBox = {top: 150, bottom: 170, left: CX - 40, right: CX - 13};
  const right: LineEyeBox = {top: 150, bottom: 170, left: CX - 9, right: CX + 40};
  assert.equal(eyesTouch(left, right), true);
  assert.equal(eyesTouch({...left, right: CX - 4}, {...right, left: CX}), false);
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

test('the widest mouth on a jawless face fires mouth-outside-face without lineNormalize (the check itself bites)', () => {
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, jaw: RANGES['head.jaw'][0]},
    mouth: {...CHARACTERS.a.mouth, w: RANGES['mouth.w'][1]}} as Character;
  const vs = lineMouthViolations(c, ['neutral', 'smile', 'laugh', 'surprise']);
  assert.ok(vs.some(v => v.code === 'mouth-outside-face'), JSON.stringify(vs));
  assert.match(vs.find(v => v.code === 'mouth-outside-face')?.message ?? '', /^[a-z]+: the mouth (leaves the face|ink touches the face outline) \(x=.+ y=.+: .+\)$/);
});

test('pr32-round1 B1: the laugh mouth hanging below the jaw corner fires per-point without normalize and clears with it', () => {
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 96, chin: 98, jaw: 0.25, chinW: 0},
    mouth: {...CHARACTERS.a.mouth, w: 32, y: 58}} as Character;
  const vs = lineMouthViolations(c, ['neutral', 'smile', 'laugh', 'surprise']);
  assert.ok(vs.some(v => v.code === 'mouth-outside-face'), JSON.stringify(vs));
  assert.match(vs.find(v => v.code === 'mouth-outside-face')?.message ?? '', /^[a-z]+: the mouth (leaves the face|ink touches the face outline) \(x=.+ y=.+: .+\)$/);
  // lineValidate normalizes the jaw to the 0.45 low end and narrows the mouth: no mouth-outside-face
  // remains (the jaw itself reports range, since 0.25 is below the line range).
  const validated = lineValidate(structuredClone(c));
  assert.ok(!validated.some(v => v.code === 'mouth-outside-face'), JSON.stringify(validated));
  assert.ok(validated.some(v => v.code === 'range' && v.group === 'head'), JSON.stringify(validated));
});

test('pr32-round2 M1: the laugh mouth ink touching the sloped jaw fires without normalize and clears with it', () => {
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 84, chin: 98, jaw: 0.65, chinW: 0},
    mouth: {...CHARACTERS.a.mouth, w: 48, y: 58}} as Character;
  const vs = lineMouthViolations(c, ['laugh']);
  assert.ok(vs.some(v => v.code === 'mouth-outside-face'), JSON.stringify(vs));
  assert.match(vs.find(v => v.code === 'mouth-outside-face')?.message ?? '', /^laugh: .*\(x=.+ y=.+: .*\)$/);
  const validated = lineValidate(structuredClone(c));
  assert.ok(!validated.some(v => v.code === 'mouth-outside-face'), JSON.stringify(validated));
});

test('pr32-round1 M3: mouth-near-eyes fires alone on surprise (w31) and clears one step inside (w30)', () => {
  const base = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 86, chin: 98, jaw: 1, chinW: 4},
    eyes: {...CHARACTERS.a.eyes, y: 28}} as Character;
  const fire = {...structuredClone(base), mouth: {w: 31, y: 58}} as Character;
  assert.deepEqual(lineMouthViolations(fire, ['surprise']).map(v => v.code), ['mouth-near-eyes']);
  const clear = {...structuredClone(base), mouth: {w: 30, y: 58}} as Character;
  assert.deepEqual(lineMouthViolations(clear, ['surprise']), []);
});

test('pr32-round1 M3: mouth-reaches-chin fires alone on laugh (y61) and clears one step inside (y60)', () => {
  const base = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 86, chin: 90, jaw: 1, chinW: 16},
    eyes: {...CHARACTERS.a.eyes, y: 14}} as Character;
  const fire = {...structuredClone(base), mouth: {w: 10, y: 61}} as Character;
  assert.deepEqual(lineMouthViolations(fire, ['laugh']).map(v => v.code), ['mouth-reaches-chin']);
  const clear = {...structuredClone(base), mouth: {w: 10, y: 60}} as Character;
  assert.deepEqual(lineMouthViolations(clear, ['laugh']), []);
});

test('pr32-round1 M3: mouth-anchor fires alone on think (w11, shift 7) and clears one step inside (w12)', () => {
  const base = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 86, chin: 98, jaw: 1, chinW: 4},
    eyes: {...CHARACTERS.a.eyes, y: 14}} as Character;
  const fire = {...structuredClone(base), mouth: {w: 11, y: 58}} as Character;
  assert.deepEqual(lineMouthViolations(fire, ['think']).map(v => v.code), ['mouth-anchor']);
  const clear = {...structuredClone(base), mouth: {w: 12, y: 58}} as Character;
  assert.deepEqual(lineMouthViolations(clear, ['think']), []);
});

test('pr32-round1 M3: brow-outside-head fires alone on surprise (eyes.y -18, out of range) and clears one step inside (-17)', () => {
  // In-range brows never leave the head (min top ~70 > 40), so the firing input uses out-of-range
  // eyes.y to push the brows above the head; lineBrowViolations checks geometry only, not ranges.
  const fire = {...structuredClone(CHARACTERS.a),
    eyes: {...CHARACTERS.a.eyes, y: -18, h: 26},
    brows: {...CHARACTERS.a.brows, thick: 4, dy: -20}} as Character;
  assert.deepEqual(lineBrowViolations(fire, ['surprise']).map(v => v.code), ['brow-outside-head', 'brow-outside-head']);
  const clear = {...structuredClone(CHARACTERS.a),
    eyes: {...CHARACTERS.a.eyes, y: -17, h: 26},
    brows: {...CHARACTERS.a.brows, thick: 4, dy: -20}} as Character;
  assert.deepEqual(lineBrowViolations(clear, ['surprise']), []);
});

test('the lowest brows over the tallest tilted eyes fire brow-into-eye without lineNormalize (the check itself bites)', () => {
  const c = {...structuredClone(CHARACTERS.a),
    brows: {...CHARACTERS.a.brows, dy: RANGES['brows.dy'][1]},
    eyes: {...CHARACTERS.a.eyes, h: RANGES['eyes.h'][1], tilt: RANGES['eyes.tilt'][1]}} as Character;
  const vs = lineBrowViolations(c, ['neutral', 'smile', 'laugh', 'surprise']);
  assert.ok(vs.some(v => v.code === 'brow-into-eye'), JSON.stringify(vs));
  assert.match(vs.find(v => v.code === 'brow-into-eye')?.message ?? '', /^[a-z]+: a brow reaches into its eye \(/);
});

test('brow-into-eye sees the flick: small tilted eyes with low brows fire on smile (aperture-only tops stay silent)', () => {
  const c = {...structuredClone(CHARACTERS.a),
    brows: {...CHARACTERS.a.brows, dy: 8},
    eyes: {...CHARACTERS.a.eyes, h: 13, tilt: 10}} as Character;
  const vs = lineBrowViolations(c, ['smile']);
  assert.ok(vs.some(v => v.code === 'brow-into-eye'), JSON.stringify(vs));
});

test('brow-into-eye clears exactly at the eye top + 1 (the +1 matches the public check)', () => {
  const c = {...structuredClone(CHARACTERS.a),
    brows: {...CHARACTERS.a.brows, dy: RANGES['brows.dy'][1]},
    eyes: {...CHARACTERS.a.eyes, h: RANGES['eyes.h'][1], tilt: RANGES['eyes.tilt'][1]}} as Character;
  const norm = lineNormalize(structuredClone(c));
  assert.ok(norm.brows.dy < c.brows.dy, `brows.dy did not move up: ${norm.brows.dy}`);
  assert.deepEqual(lineBrowViolations(norm, ['neutral', 'smile', 'laugh', 'surprise']), [],
    JSON.stringify(lineBrowViolations(norm, ['neutral', 'smile', 'laugh', 'surprise'])));
});

test('the wide-face feature corners (mouth.w, mouth.y, eyes.y ends on an otherwise all-high character) validate empty', () => {
  // A fast subset of the 2048-combo lineFeatureRanges sweep (the full sweep runs in `pnpm measure`):
  // 2 x 2 x 2 = 8 combos, combined from the LINE_RANGES ends like the sweep.
  const base = structuredClone(CHARACTERS.a) as Character;
  base.head.cheek = LINE_RANGES['head.cheek'][1];
  base.head.chin = LINE_RANGES['head.chin'][1];
  base.head.jaw = LINE_RANGES['head.jaw'][1];
  base.head.chinW = LINE_RANGES['head.chinW'][1];
  base.eyes.h = LINE_RANGES['eyes.h'][1];
  base.eyes.tilt = LINE_RANGES['eyes.tilt'][1];
  base.brows.thick = LINE_RANGES['brows.thick'][1];
  base.brows.dy = LINE_RANGES['brows.dy'][1];
  for (const w of [LINE_RANGES['mouth.w'][0], LINE_RANGES['mouth.w'][1]]) {
    for (const y of [LINE_RANGES['mouth.y'][0], LINE_RANGES['mouth.y'][1]]) {
      for (const ey of [LINE_RANGES['eyes.y'][0], LINE_RANGES['eyes.y'][1]]) {
        const c = structuredClone(base);
        c.mouth.w = w; c.mouth.y = y; c.eyes.y = ey;
        assert.deepEqual(lineValidate(c), [], `mouth.w=${w} mouth.y=${y} eyes.y=${ey}: ${JSON.stringify(lineValidate(c))}`);
      }
    }
  }
});

test('the mouth loop narrows where the drawn mouth misses the outline clearance (normal direction)', () => {
  const c = {...structuredClone(CHARACTERS.a),
    head: {cheek: 74, chin: 90, jaw: 1, chinW: 0},
    eyes: {...CHARACTERS.a.eyes, y: 14},
    mouth: {w: 48, y: 58}} as Character;
  const norm = lineNormalize(structuredClone(c));
  assert.equal(norm.mouth.w, 20);
  assert.equal(norm.mouth.y, 58);
  assert.deepEqual(lineValidate(c), [], JSON.stringify(lineValidate(c)));
});

test('pr32-round3 m1: the mouth loop moves a chin-hitting mouth up (w10 y61 -> y59)', () => {
  // The move-up step (mouth.y down) runs when mouth.w is already 10 and mouth-outside-face/mouth-reaches-chin fire
  // without blush-into-mouth: laugh at y61 leaves the outline and reaches the chin, at y60 touches the
  // outline, at y59 clears.
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 74, chin: 90, jaw: 0.45, chinW: 0},
    eyes: {...CHARACTERS.a.eyes, y: 14},
    mouth: {w: 10, y: 61}} as Character;
  assert.deepEqual(lineNormalize(structuredClone(c)).mouth, {w: 10, y: 59});
  assert.deepEqual(lineValidate(structuredClone(c)), [], JSON.stringify(lineValidate(structuredClone(c))));
});

test('one step above the LINE_RANGES brows.dy and mouth.w ends reports range', () => {
  const [, dyHi, dySt] = LINE_RANGES['brows.dy'];
  const dy = {...structuredClone(CHARACTERS.a), brows: {...CHARACTERS.a.brows, dy: dyHi + dySt}} as Character;
  assert.ok(lineValidate(dy).some(v => v.group === 'brows' && v.code === 'range'), JSON.stringify(lineValidate(dy)));
  const [, wHi, wSt] = LINE_RANGES['mouth.w'];
  const w = {...structuredClone(CHARACTERS.a), mouth: {...CHARACTERS.a.mouth, w: wHi + wSt}} as Character;
  assert.ok(lineValidate(w).some(v => v.group === 'mouth' && v.code === 'range'), JSON.stringify(lineValidate(w)));
});
