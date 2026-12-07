import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHARACTERS, CX, CY, PRESETS, faceFragment} from '../src/index.ts';
import type {Character} from '../src/index.ts';
import {LINE_INK, LINE_PAPER, lineBrow, lineBrows, lineEyes, lineFragment, lineNormalize} from '../src/line/index.ts';

const EXPRS = ['neutral', 'smile', 'laugh', 'surprise'];
const PEOPLE: ReadonlyArray<readonly [string, Character]> = [['a', CHARACTERS.a], ['b', CHARACTERS.b], ['m', CHARACTERS.m]];

/** Brows whose paper underlay (same `d`, 5.5 wide) sits before the eyes: the underlay shares the brow's `d` and appears before it (with the eyes between, not directly below). The eye marker is the whole drawn eye layer, so the closed laugh eyes count too (pr32-round2 n1). */
const underlaidBrows = (fragment: string, eyeSvg: string): string[] => {
  const underRe = new RegExp(`<path d="([^"]+)" fill="${LINE_PAPER}" stroke="${LINE_PAPER}" stroke-width="5.5" stroke-linejoin="round"/>`, 'g');
  const browRe = new RegExp(`<path d="([^"]+)" fill="${LINE_INK}" stroke="${LINE_INK}" stroke-width="1.5" stroke-linejoin="round"/>`, 'g');
  const unders = [...fragment.matchAll(underRe)].map(m => ({d: m[1] ?? '', idx: m.index ?? -1}));
  const brows = [...fragment.matchAll(browRe)].map(m => ({d: m[1] ?? '', idx: m.index ?? -1}));
  const eyeIdx = fragment.indexOf(eyeSvg);
  return brows.filter(b => unders.some(u => u.d === b.d && u.idx < eyeIdx && eyeIdx < b.idx)).map(b => b.d);
};

test('every brow keeps its paper underlay (stroke-width 5.5, same d) before the eyes', () => {
  for (const [id, ch] of PEOPLE) for (const e of EXPRS) {
    const {fragment} = lineFragment(ch, e);
    const eyeSvg = lineEyes(lineNormalize(ch), e).svg;
    assert.ok(fragment.includes(eyeSvg), `${id}/${e}: the eye layer marks the order`);
    assert.equal(underlaidBrows(fragment, eyeSvg).length, 2, `${id}/${e}`);
    assert.equal((fragment.match(/stroke-width="5.5"/g) ?? []).length, 2, `${id}/${e}: only the two underlays are 5.5 wide`);
    // The old directly-below pairing is gone (the eyes sit between the underlay and the brow).
    const adjacent = new RegExp(`<path d="([^"]+)" fill="${LINE_PAPER}" stroke="${LINE_PAPER}" stroke-width="5.5" stroke-linejoin="round"/><path d="([^"]+)" fill="${LINE_INK}" stroke="${LINE_INK}" stroke-width="1.5" stroke-linejoin="round"/>`, 'g');
    assert.equal([...fragment.matchAll(adjacent)].filter(m => m[1] === m[2]).length, 0, `${id}/${e}: no underlay sits directly below its brow`);
  }
});

test('the line brow d matches the colored brow d to the last character (a/b/m x 4 expressions)', () => {
  for (const [id, ch] of PEOPLE) for (const e of EXPRS) {
    const line = underlaidBrows(lineFragment(ch, e).fragment, lineEyes(lineNormalize(ch), e).svg);
    const colored = faceFragment(ch, e).features.brows.map(b => (b.svg.match(/<path d="([^"]+)"/) ?? [])[1] ?? '');
    assert.equal(line.length, 2, `${id}/${e}: two line brows`);
    assert.equal(colored.length, 2, `${id}/${e}: two colored brows`);
    assert.deepEqual(line, colored, `${id}/${e}: line ${JSON.stringify(line)} vs colored ${JSON.stringify(colored)}`);
  }
});

test('noBrowUnderlay draws the brows without any underlay', () => {
  for (const [id, ch] of PEOPLE) for (const e of EXPRS) {
    const {fragment} = lineFragment(ch, e, {noBrowUnderlay: true});
    assert.equal(underlaidBrows(fragment, lineEyes(lineNormalize(ch), e).svg).length, 0, `${id}/${e}`);
    assert.ok(!fragment.includes(`stroke="${LINE_PAPER}"`), `${id}/${e}: no paper stroke left`);
    assert.ok(fragment.includes(`fill="${LINE_INK}"`), `${id}/${e}: the brows are still drawn`);
  }
});

test('pr32-round1 M1: the brow underlays sit below the eyes (no eye ink under the paper)', () => {
  const c = {...structuredClone(CHARACTERS.a),
    head: {...CHARACTERS.a.head, cheek: 74, chin: 90, jaw: 0.65, chinW: 0},
    eyes: {...CHARACTERS.a.eyes, w: 18, h: 13, tilt: -8, y: 14, gap: 38},
    brows: {...CHARACTERS.a.brows, thick: 4, dy: 8}} as Character;
  const {fragment} = lineFragment(c, 'neutral');
  const underlayIdx = [...fragment.matchAll(/stroke-width="5\.5"/g)].map(m => m.index ?? -1);
  assert.equal(underlayIdx.length, 2);
  const eyeIdx = fragment.indexOf(lineEyes(lineNormalize(c), 'neutral').svg);
  assert.ok(eyeIdx > 0, 'the eyes are drawn');
  for (const u of underlayIdx) {
    assert.ok(u < eyeIdx, `underlay at ${u} is not below the eyes (${eyeIdx})`);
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
  const smileEyes = lineEyes(lineNormalize(CHARACTERS.a), 'smile').svg;
  assert.equal(underlaidBrows(full, smileEyes).length, 2);
  for (const opts of [{features: false}, {features: 'lines'}] as const) {
    const {fragment, tapers} = lineFragment(CHARACTERS.a, 'smile', opts);
    assert.equal(underlaidBrows(fragment, smileEyes).length, 0, JSON.stringify(opts));
    assert.ok(!tapers.some(t => t.part.startsWith('brow-')), JSON.stringify(opts));
  }
});
