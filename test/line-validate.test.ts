import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHARACTERS, RANGES} from '../src/index.ts';
import type {Character} from '../src/index.ts';
import {lineValidate} from '../src/line/index.ts';
import {lineGrid} from '../tools/measure-line.ts';

test('the head grid (low, stepped middle, high) x 4 expressions has no line violations', () => {
  const grid = lineGrid();
  assert.equal(grid.length, 12);
  for (const c of grid) assert.deepEqual(lineValidate(c), [], JSON.stringify(c.head));
});

test('one step outside a non-hair range is still reported', () => {
  const [, hi, st] = RANGES['head.cheek'];
  const c = {...structuredClone(CHARACTERS.a), head: {...CHARACTERS.a.head, cheek: hi + st}} as Character;
  const vs = lineValidate(c);
  assert.ok(vs.some(v => v.group === 'head' && v.code === 'range'), JSON.stringify(vs));
});

test('broken hair values produce no hair violations (the L1a hair is provisional)', () => {
  const c = {...structuredClone(CHARACTERS.a), hair: {...CHARACTERS.a.hair, highlight: false, strands: 0}} as Character;
  const vs = lineValidate(c);
  assert.ok(vs.every(v => v.group !== 'hair'), JSON.stringify(vs));
  assert.ok(vs.length === 0, JSON.stringify(vs));
});
