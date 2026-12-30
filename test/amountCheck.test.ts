import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimate } from '../server/estimate.ts';
import { amountsIn, unsupportedAmounts } from '../src/amountCheck.ts';

const READ: [string, number[]][] = [
  ['It costs $3,740 to $7,480.', [3740, 7480]],
  ['Between $3,740–7,480 in all', [3740, 7480]],
  ['About $4k, or $1.2 million for the block', [4000, 1_200_000]],
  ['USD 3,740 or 7,480 dollars', [3740, 7480]],
  ['3,740 to 7,480 USD', [3740, 7480]],
  ['$**3,740** in total', [3740]],
  ['بین ۳٬۷۴۰ تا ۷٬۴۸۰ دلار', [3740, 7480]],
  ['بين ٣٬٧٤٠$ و $٧٬٤٨٠', [3740, 7480]],
  ['3,740 $ to 7,480 $', [3740, 7480]],
  ['400 sq ft of floor, 2 rooms, 10%', []],
  ['The total is $3,740. Yes, $3,740.', [3740]],
];

for (const [text, amounts] of READ) {
  test(`reads ${JSON.stringify(text)}`, () => assert.deepEqual(amountsIn(text), amounts));
}

const FLOOR = estimate([{ id: 'hardwood-refinish', quantity: 400 }]);

test('passes the figures of the estimate', () => {
  assert.deepEqual(unsupportedAmounts('Refinishing is $1,600 to $3,200, or $1,760–$3,520 with contingency.', [FLOOR], []), []);
});

test('reports a rounded and an invented figure', () => {
  assert.deepEqual(unsupportedAmounts('Around $1,800 to $3,500, plus $250 for delivery.', [FLOOR], []), [1800, 3500, 250]);
});

test('reports every figure when nothing was estimated', () => {
  assert.deepEqual(unsupportedAmounts('A new roof is about $12,000.', [], ['How much is a new roof?']), [12_000]);
});

test('lets the answer repeat the budget the visitor gave', () => {
  assert.deepEqual(unsupportedAmounts('Your $5,000 budget covers $1,760.', [FLOOR], ['I have $5,000']), []);
});

test('does not take a quantity for money', () => {
  assert.deepEqual(unsupportedAmounts('That is $400.', [FLOOR], ['I have 400 sq ft']), [400]);
});
