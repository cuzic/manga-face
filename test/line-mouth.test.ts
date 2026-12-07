import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHARACTERS, CX, CY, PRESETS} from '../src/index.ts';
import type {Character} from '../src/index.ts';
import {faceSegs, flatten} from '../src/geometry.ts';
import type {Pt} from '../src/geometry.ts';
import {LINE_EXPRS, LINE_GRAY, LINE_INK, LINE_PAPER, LINE_RANGES, OUTLINE_W, blushBase, blushOutsideFace, blushPoints, blushViolations, lineBlush, lineBlushMouthViolations, lineBlushViolations, lineEyes, lineFragment, lineMouth, lineNormalize, lineValidate, mouthOutsideFace} from '../src/line/index.ts';

const PEOPLE: ReadonlyArray<readonly [string, Character]> = [['a', CHARACTERS.a], ['b', CHARACTERS.b], ['m', CHARACTERS.m]];

test('issue #26: head.jaw = 0 on character a reports only the head.jaw range, and normalizing to the jaw low end fits the drawn mouth in the face', () => {
  const c = {...structuredClone(CHARACTERS.a), head: {...CHARACTERS.a.head, jaw: 0}} as Character;
  // (a) lineValidate reports the head.jaw range only (no mouth violations).
  assert.deepEqual(lineValidate(c), [{group: 'head', code: 'range', message: 'head.jaw=0 is outside 0.45..1'}]);
  // (b) lineNormalize lifts the jaw to the low end, and every drawn mouth point (normal clearance, like the validator)
  // fits in the face on all 4 expressions.
  const norm = lineNormalize(c);
  assert.equal(norm.head.jaw, LINE_RANGES['head.jaw'][0]);
  assert.equal(norm.head.jaw, 0.45);
  const face = flatten(faceSegs(norm.head));
  for (const e of LINE_EXPRS) {
    const mo = lineMouth(PRESETS[e]!.mouth, norm.mouth.w, CY + norm.mouth.y, 'mo');
    assert.equal(mouthOutsideFace(face, mo), null, `${e}: ${JSON.stringify(mouthOutsideFace(face, mo))}`);
  }
});

test('outline clearance passes exactly at the limit and fires 0.2 inside (pr32-round2 M1)', () => {
  const face: Pt[] = [[100, 100], [200, 100], [200, 200], [100, 200]];
  const smile = lineMouth(PRESETS['smile']!.mouth, 16, CY + 64, 'mo');
  const laugh = lineMouth(PRESETS['laugh']!.mouth, 16, CY + 64, 'mo');
  // taper mouth (r 0): the limit is OUTLINE_W/2 + 2
  assert.equal(mouthOutsideFace(face, {...smile, points: [[150, 100 + OUTLINE_W / 2 + 2]]}), null);
  assert.notEqual(mouthOutsideFace(face, {...smile, points: [[150, 100 + OUTLINE_W / 2 + 2 - 0.2]]}), null);
  // closed mouth (r 1.8): the limit is OUTLINE_W/2 + 2 + 1.8
  assert.equal(mouthOutsideFace(face, {...laugh, points: [[150, 100 + OUTLINE_W / 2 + 2 + 1.8]]}), null);
  assert.notEqual(mouthOutsideFace(face, {...laugh, points: [[150, 100 + OUTLINE_W / 2 + 2 + 1.8 - 0.2]]}), null);
  // blush ends (r 1.5): the limit is OUTLINE_W/2 + 2 + 1.5
  assert.equal(blushOutsideFace(face, [[150, 100 + OUTLINE_W / 2 + 2 + 1.5]]), null);
  assert.notEqual(blushOutsideFace(face, [[150, 100 + OUTLINE_W / 2 + 2 + 1.5 - 0.2]]), null);
  // inside the outline but too close reports touching; outside reports leaving whatever the distance
  const touching = mouthOutsideFace(face, {...smile, points: [[150, 100 + OUTLINE_W / 2 + 2 - 0.2]]});
  assert.equal(touching?.outside, false);
  const leaving = mouthOutsideFace(face, {...smile, points: [[150, 99]]});
  assert.equal(leaving?.outside, true);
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
    const vals = [...fragment.matchAll(/(?:fill|stroke|stop-color)="([^"]+)"/g)].map(m => m[1] ?? '');
    assert.ok(vals.length > 0, `${id}/${e}: no paint found`);
    for (const v of vals) {
      const low = v.toLowerCase();
      assert.ok([LINE_INK, LINE_PAPER, LINE_GRAY].includes(low) || low === 'none' || /^url\(#.+\)$/.test(v), `${id}/${e}: ${v}`);
    }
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

test('layers read brow underlay, eyes, brow, nose, mouth, blush (all 4 expressions, laugh included)', () => {
  for (const e of LINE_EXPRS) {
    const {fragment} = lineFragment(CHARACTERS.a, e);
    const unders = [...fragment.matchAll(/stroke-width="5\.5"/g)].map(m => m.index ?? -1);
    const iEye = fragment.indexOf(lineEyes(lineNormalize(CHARACTERS.a), e).svg);
    const iBrow = fragment.indexOf('stroke-width="1.5"');
    const iNose = fragment.indexOf('stroke-width="3.2"');
    const iMouth = fragment.indexOf(`fill="${LINE_INK}"`, iNose);
    const iBlush = fragment.indexOf('l6 -10');
    assert.equal(unders.length, 2, e);
    const [u1, u2] = unders as [number, number];
    assert.ok(u1 >= 0 && u2 > u1 && iEye > u2 && iBrow > iEye && iNose > iBrow && iMouth > iNose,
      `${e}: ${u1} ${u2} ${iEye} ${iBrow} ${iNose} ${iMouth}`);
    if (PRESETS[e]?.blush) assert.ok(iBlush > iMouth, `${e}: blush at ${iBlush}`);
    else assert.equal(iBlush, -1, `${e}: no blush`);
  }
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

test('the blush base leaves a, b and m where the colored blush sits (W - 34)', () => {
  for (const [id, ch0] of PEOPLE) {
    const ch = lineNormalize(ch0);
    const face = flatten(faceSegs(ch.head));
    assert.equal(blushBase(ch.head.cheek, face), ch.head.cheek - 34, id);
  }
});

test('pr32-round2 M2: the laugh mouth corners cutting into the slashes fire without normalize and clear with it', () => {
  // In range at the jaw low end (pr32-round3 n1): raw the slashes touch the laugh mouth (slash 0:
  // 1.8 < 5.3); lineNormalize narrows the mouth to w15 and lineValidate stays empty.
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 74, chin: 90, jaw: 0.45, chinW: 8},
    mouth: {...CHARACTERS.a.mouth, w: 29, y: 58}} as Character;
  const vs = lineBlushMouthViolations(c, ['laugh']);
  assert.ok(vs.some(v => v.code === 'blush-into-mouth' && v.group === 'mouth'), JSON.stringify(vs));
  assert.deepEqual(lineNormalize(structuredClone(c)).mouth, {w: 15, y: 58});
  const validated = lineValidate(structuredClone(c));
  assert.deepEqual(validated, [], JSON.stringify(validated));
});

test('pr32-round3 m1: the smile mouth corners cutting into the slashes fire without normalize and clear with it', () => {
  // The taper branch of the shared blush-into-mouth check (r 0, limit 3.5): raw the slashes touch the
  // smile mouth (slash 0: 2.1 < 3.5); lineNormalize narrows the mouth to w12 and lineValidate stays empty.
  // lineValidate never reports blush-into-mouth in range (narrowing clears every touch), so the shared
  // check is pinned directly through lineBlushMouthViolations, like the M2 repro above.
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 74, chin: 90, jaw: 0.45, chinW: 0},
    mouth: {...CHARACTERS.a.mouth, w: 40, y: 58}} as Character;
  const vs = lineBlushMouthViolations(c, ['smile']);
  assert.ok(vs.some(v => v.code === 'blush-into-mouth' && v.group === 'mouth'), JSON.stringify(vs));
  assert.deepEqual(lineNormalize(structuredClone(c)).mouth, {w: 12, y: 58});
  assert.deepEqual(lineValidate(structuredClone(c)), [], JSON.stringify(lineValidate(structuredClone(c))));
});

test('pr32-round3 M1: the stepped-in slashes clear the outline on narrow low-jaw heads', () => {
  // At the jaw low end (0.45) the base steps down from W - 34 until every slash end clears
  // outlineClearance (r 1.5); the fixed W - 34 placement fires on each of these heads.
  const cases: ReadonlyArray<readonly [number, number, number, number]> = [
    // [cheek, chin, chinW, stepped base]
    [74, 90, 0, 30], [74, 90, 16, 36], [80, 90, 0, 33], [96, 90, 0, 41.5],
  ];
  for (const [cheek, chin, chinW, want] of cases) {
    const c = {...structuredClone(CHARACTERS.a),
      head: {...CHARACTERS.a.head, cheek, chin, jaw: 0.45, chinW}} as Character;
    const face = flatten(faceSegs(c.head));
    const base = blushBase(c.head.cheek, face);
    const id = `${cheek}/${chin}/0.45/${chinW}`;
    assert.equal(base, want, `${id}: the base did not step to ${want}`);
    assert.equal(blushOutsideFace(face, blushPoints(base)), null, `${id}: ${JSON.stringify(blushOutsideFace(face, blushPoints(base)))}`);
    assert.notEqual(blushOutsideFace(face, blushPoints(c.head.cheek - 34)), null, `${id}: the fixed base clears`);
  }
});

test('pr32-round1 M2: on the low-jaw repro every slash end stays in the face', () => {
  // blush-outside-face is a guard: in-range input never fires it through lineValidate (the sweep
  // is 0), so these tests feed geometry to the check directly instead of normalizing.
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 90, chin: 90, jaw: 0.65, chinW: 0}} as Character;
  const face = flatten(faceSegs(c.head));
  const base = blushBase(c.head.cheek, face);
  assert.ok(base < c.head.cheek - 34, `the base hugs the narrow face: ${base}`);
  const points = blushPoints(base);
  assert.equal(points.length, 12);
  assert.equal(blushOutsideFace(face, points), null, JSON.stringify(blushOutsideFace(face, points)));
  assert.deepEqual(lineBlushViolations(c, LINE_EXPRS), []);
  // The drawing and the check share the points: every slash lower end in the svg is a checked point.
  const xs = [...lineBlush(c.head).matchAll(/M(-?[0-9.]+) 194l6 -10/g)].map(m => Number(m[1]));
  assert.equal(xs.length, 6);
  xs.forEach((x, k) => assert.equal(x, Math.round(points[k * 2]![0] * 10) / 10, `slash ${k}`));
});

test('the blush check fires on the old fixed W - 34 placement at a low jaw', () => {
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 90, chin: 90, jaw: 0.25, chinW: 0}} as Character;
  const face = flatten(faceSegs(c.head));
  const fixed = blushPoints(c.head.cheek - 34);
  assert.notEqual(blushOutsideFace(face, fixed), null);
  for (const e of ['smile', 'laugh']) {
    const vs = blushViolations(face, fixed, e);
    assert.equal(vs.length, 1, e);
    assert.equal(vs[0]?.group, 'head');
    assert.equal(vs[0]?.code, 'blush-outside-face');
    assert.equal(vs[0]?.expression, e);
    assert.match(vs[0]?.message ?? '', /(leaves the face|touches the face outline) \(x=.* y=.*: .*\)/, e);
  }
});
