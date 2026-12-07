import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHARACTERS, CX, CY, PRESETS, faceFragment} from '../src/index.ts';
import type {Character} from '../src/index.ts';
import {LINE_INK, LINE_PAPER, lineBrow, lineBrows, lineFragment, lineNormalize} from '../src/line/index.ts';

const EXPRS = ['neutral', 'smile', 'laugh', 'surprise'];
const PEOPLE: ReadonlyArray<readonly [string, Character]> = [['a', CHARACTERS.a], ['b', CHARACTERS.b], ['m', CHARACTERS.m]];

/** Paper-underlay + ink-brow pairs: the underlay keeps the brow's `d` and sits directly below it. */
const underlaidBrows = (fragment: string): string[] => {
  const re = new RegExp(`<path d="([^"]+)" fill="${LINE_PAPER}" stroke="${LINE_PAPER}" stroke-width="5.5" stroke-linejoin="round"/><path d="([^"]+)" fill="${LINE_INK}" stroke="${LINE_INK}" stroke-width="1.5" stroke-linejoin="round"/>`, 'g');
  return [...fragment.matchAll(re)].filter(m => m[1] === m[2]).map(m => m[1] ?? '');
};

test('every brow keeps its paper underlay (stroke-width 5.5, same d) directly below it', () => {
  for (const [id, ch] of PEOPLE) for (const e of EXPRS) {
    const {fragment} = lineFragment(ch, e);
    assert.equal(underlaidBrows(fragment).length, 2, `${id}/${e}`);
    assert.equal((fragment.match(/stroke-width="5.5"/g) ?? []).length, 2, `${id}/${e}: only the two underlays are 5.5 wide`);
  }
});

test('the line brow d matches the colored brow d to the last character (a/b/m x 4 expressions)', () => {
  for (const [id, ch] of PEOPLE) for (const e of EXPRS) {
    const line = underlaidBrows(lineFragment(ch, e).fragment);
    const colored = faceFragment(ch, e).features.brows.map(b => (b.svg.match(/<path d="([^"]+)"/) ?? [])[1] ?? '');
    assert.equal(line.length, 2, `${id}/${e}: two line brows`);
    assert.equal(colored.length, 2, `${id}/${e}: two colored brows`);
    assert.deepEqual(line, colored, `${id}/${e}: line ${JSON.stringify(line)} vs colored ${JSON.stringify(colored)}`);
  }
});

test('noBrowUnderlay draws the brows without any underlay', () => {
  for (const [id, ch] of PEOPLE) for (const e of EXPRS) {
    const {fragment} = lineFragment(ch, e, {noBrowUnderlay: true});
    assert.equal(underlaidBrows(fragment).length, 0, `${id}/${e}`);
    assert.ok(!fragment.includes(`stroke="${LINE_PAPER}"`), `${id}/${e}: no paper stroke left`);
    assert.ok(fragment.includes(`fill="${LINE_INK}"`), `${id}/${e}: the brows are still drawn`);
  }
});

test('the surprise brow sits above the neutral brow', () => {
  for (const [id, ch] of PEOPLE) {
    const c = lineNormalize(ch);
    const neutral = lineBrows(c, 'neutral').boxes, surprise = lineBrows(c, 'surprise').boxes;
    surprise.forEach((box, i) => assert.ok(box.bottom < (neutral[i]?.bottom ?? 0), `${id}/side${i}`));
  }
});

test('brow lens widths plus the 1.5 outline stay at or above 2.8 at the brows.thick low end (4)', () => {
  const c = {...structuredClone(CHARACTERS.a), brows: {...CHARACTERS.a.brows, thick: 4}} as Character;
  const eyeY = CY + c.eyes.y;
  for (const e of EXPRS) for (const s of [-1, 1] as const) {
    const b = lineBrow(PRESETS[e]!.brow, c.brows.thick, s, CX + s * c.eyes.gap, eyeY, c.eyes.h, c.brows.dy);
    assert.equal(b.taper.widths.length, 10, `${e}/${s}`);
    assert.ok(b.taper.widths.every(w => w >= 2.8), `${e}/${s}: ${JSON.stringify(b.taper.widths)}`);
  }
});

test('a brow angle past 45 degrees throws the colored RangeError', () => {
  const c = lineNormalize(CHARACTERS.a);
  const eyeY = CY + c.eyes.y;
  assert.throws(() => lineBrow({angle: 46}, c.brows.thick, 1, CX + c.eyes.gap, eyeY, c.eyes.h, c.brows.dy),
    /Brow angle 46 is outside the supported range\. Use an angle between -45 and 45 degrees\./);
});

test('features false leaves out the brows, and lines leaves out the brows too (ADR 0004 D6)', () => {
  const full = lineFragment(CHARACTERS.a, 'smile').fragment;
  assert.equal(underlaidBrows(full).length, 2);
  for (const opts of [{features: false}, {features: 'lines'}] as const) {
    const {fragment, tapers} = lineFragment(CHARACTERS.a, 'smile', opts);
    assert.equal(underlaidBrows(fragment).length, 0, JSON.stringify(opts));
    assert.ok(!tapers.some(t => t.part.startsWith('brow-')), JSON.stringify(opts));
  }
});
