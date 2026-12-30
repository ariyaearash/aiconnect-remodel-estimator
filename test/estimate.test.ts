import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOG } from '../server/catalog.ts';
import { estimate, EstimateError } from '../server/estimate.ts';

test('prices each line and adds the contingency', () => {
  const result = estimate([{ id: 'hardwood-refinish', quantity: 400 }, { id: 'interior-paint', quantity: 900 }]);
  assert.deepEqual(result.lines.map(({ low, high }) => [low, high]), [[1600, 3200], [1800, 3600]]);
  assert.deepEqual(result.subtotal, { low: 3400, high: 6800 });
  assert.deepEqual(result.contingency, { low: 340, high: 680 });
  assert.deepEqual(result.total, { low: 3740, high: 7480 });
});

test('the lines add up to the subtotal when quantities are fractions', () => {
  const { lines, subtotal } = estimate([{ id: 'tile-backsplash', quantity: 30.33 }, { id: 'floor-tile', quantity: 81.47 }]);
  assert.equal(lines.reduce((sum, line) => sum + line.low, 0), subtotal.low);
  assert.equal(lines.reduce((sum, line) => sum + line.high, 0), subtotal.high);
  assert.ok([...lines, subtotal].every(({ low, high }) => Number.isInteger(low) && Number.isInteger(high)));
});

const REFUSED: [string, { id: string; quantity: number }[], RegExp][] = [
  ['no item', [], /at least one/],
  ['an unknown item', [{ id: 'roof', quantity: 1 }], /Unknown work item "roof"/],
  ['a repeated item', [{ id: 'toilet', quantity: 1 }, { id: 'toilet', quantity: 1 }], /listed twice/],
  ['a zero quantity', [{ id: 'toilet', quantity: 0 }], /more than zero/],
  ['a quantity that is not a number', [{ id: 'toilet', quantity: Number.NaN }], /more than zero/],
  ['half a piece', [{ id: 'toilet', quantity: 1.5 }], /whole pieces/],
  ['an implausible quantity', [{ id: 'vinyl-plank', quantity: 90_000 }], /confirm the measurement/],
];

for (const [what, items, message] of REFUSED) {
  test(`refuses ${what}`, () => {
    assert.throws(() => estimate(items), (error) => error instanceof EstimateError && message.test(error.message));
  });
}

test('every item of the price book is usable', () => {
  assert.equal(new Set(CATALOG.map(({ id }) => id)).size, CATALOG.length);
  assert.ok(CATALOG.every(({ low, high, maxQuantity }) => low > 0 && low < high && maxQuantity >= 1));
});
