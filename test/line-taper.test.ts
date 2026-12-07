import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Pt, Seg} from '../src/geometry.ts';
import {taper} from '../src/line/index.ts';

const straight: Seg[] = [['M', [0, 0]], ['L', [100, 0]]];

/** The emitted `d` read back to absolute coordinates (the first pair is absolute, the rest are relative; accumulated in integer tenths so no float error piles up). */
const absolutePoints = (d: string): Pt[] => {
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

test('a straight centerline with full ramps keeps max width over the measured middle', () => {
  const {d, widths} = taper(straight, {max: 4, tip: 1, rampIn: 0.2, rampOut: 0.2});
  assert.equal(widths.length, 10);
  assert.ok(widths.every(w => Math.abs(w - 4) <= 0.15), JSON.stringify(widths));
  assert.match(d, /^M[^Z]+Z$/);
});

test('a curved centerline keeps max width over the measured middle (perpendicular to the local tangent)', () => {
  const arc: Seg[] = [['M', [0, 0]], ['Q', [8, 8], [0, 16]]];
  const {widths} = taper(arc, {max: 4, tip: 1, rampIn: 0.2, rampOut: 0.2});
  assert.equal(widths.length, 10);
  assert.ok(widths.every(w => Math.abs(w - 4) <= 0.15), JSON.stringify(widths));
});

test('a 90-degree V throws: a corner past 30 degrees is drawn as two tapers (pr30-round1 m1)', () => {
  const v: Seg[] = [['M', [0, 0]], ['L', [24, 24]], ['L', [48, 0]]];
  assert.throws(() => taper(v, {max: 3, tip: 1, rampIn: 0.2, rampOut: 0.2}), /bends past 30 degrees/);
});

test('a 45-degree fold throws and a 25-degree fold passes (pr30-round2 m2)', () => {
  const fold45: Seg[] = [['M', [0, 0]], ['L', [50, 0]], ['L', [85.4, 35.4]]];
  assert.throws(() => taper(fold45, {max: 3, tip: 1, rampIn: 0.2, rampOut: 0.2}), /bends past 30 degrees/);
  const fold25: Seg[] = [['M', [0, 0]], ['L', [50, 0]], ['L', [95.3, 21.1]]];
  assert.doesNotThrow(() => taper(fold25, {max: 3, tip: 1, rampIn: 0.2, rampOut: 0.2}));
});

test('grow thins the start and widens towards the end', () => {
  const {widths} = taper(straight, {max: 5, tip: 1, rampIn: 0, rampOut: 0, grow: 0.4});
  assert.equal(widths.length, 10);
  assert.ok(widths.every((w, i) => i === 0 || w >= (widths[i - 1] ?? 0)), JSON.stringify(widths));
  assert.ok(Math.abs((widths[0] ?? 0) - 3.46) <= 0.15, JSON.stringify(widths));
  assert.ok(Math.abs((widths[9] ?? 0) - 4.54) <= 0.15, JSON.stringify(widths));
});

test('grow outside 0..0.5 throws', () => {
  assert.throws(() => taper(straight, {max: 5, tip: 1, rampIn: 0, rampOut: 0, grow: 0.6}), /grow 0\.6 is outside 0\.\.0\.5/);
});

test('a zero ramp keeps full width on that side', () => {
  const {widths} = taper(straight, {max: 4, tip: 1, rampIn: 0, rampOut: 0});
  assert.ok(widths.every(w => w === 4), JSON.stringify(widths));
});

test('ramps outside 0..0.2 and max below the minimum open width throw', () => {
  assert.throws(() => taper(straight, {max: 4, tip: 1, rampIn: 0.3, rampOut: 0.2}), /rampIn 0\.3 is outside 0\.\.0\.2/);
  assert.throws(() => taper(straight, {max: 4, tip: 1, rampIn: 0.2, rampOut: 0.3}), /rampOut 0\.3 is outside 0\.\.0\.2/);
  assert.throws(() => taper(straight, {max: 2, tip: 1, rampIn: 0.2, rampOut: 0.2}), /max 2 is below the minimum open width 2\.8/);
});

test('a non-finite tip or max, or a tip outside 0 < tip <= max, throws', () => {
  assert.throws(() => taper(straight, {max: 4, tip: NaN, rampIn: 0.2, rampOut: 0.2}), /tip NaN is not finite/);
  assert.throws(() => taper(straight, {max: Infinity, tip: 1, rampIn: 0.2, rampOut: 0.2}), /max Infinity is not finite/);
  assert.throws(() => taper(straight, {max: 4, tip: 5, rampIn: 0.2, rampOut: 0.2}), /tip 5 is outside 0 < tip <= max \(4\)/);
});

test('the relative taper path reads back to the rounded outline points exactly (straight, Q arc, 25-degree fold, 90-degree V as two tapers)', () => {
  // A sharp 90-degree V in one taper throws (see above), so the V is drawn as two tapers, one leg each.
  const cases: ReadonlyArray<readonly [string, Seg[]]> = [
    ['straight', straight],
    ['Q arc', [['M', [0, 0]], ['Q', [8, 8], [0, 16]]]],
    ['25-degree fold', [['M', [0, 0]], ['L', [50, 0]], ['L', [95.3, 21.1]]]],
    ['V leg 1', [['M', [0, 0]], ['L', [24, 24]]]],
    ['V leg 2', [['M', [24, 24]], ['L', [48, 0]]]],
  ];
  for (const [id, center] of cases) {
    const {d, points} = taper(center, {max: 4, tip: 1, rampIn: 0.2, rampOut: 0.2});
    assert.match(d, /^M-?\d+(\.\d+)? -?\d+(\.\d+)?l/, `${id}: ${d.slice(0, 40)}`);
    assert.doesNotMatch(d, /L/, `${id}: the path stays relative after M`);
    // -0 reads back as 0 (String(-0) is "0"), so normalize it before comparing.
    const noNegZero = (v: number): number => (v === 0 ? 0 : v);
    const rounded = points.map(([x, y]): Pt => [noNegZero(Math.round(x * 10) / 10), noNegZero(Math.round(y * 10) / 10)]);
    assert.deepEqual(absolutePoints(d), rounded, id);
  }
});
