import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Seg} from '../src/geometry.ts';
import {taper} from '../src/line/index.ts';

const straight: Seg[] = [['M', [0, 0]], ['L', [100, 0]]];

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
