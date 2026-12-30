// All of the money math. It takes item ids and quantities, never a price, and works in whole dollars so that the lines
// always add up to the subtotal the visitor sees.

import { CATALOG } from './catalog.ts';
import type { Unit } from './catalog.ts';

export const CONTINGENCY_PERCENT = 10;

// The last thing a model reads before it answers. Said in the system prompt alone, the language was often forgotten: the
// evals caught English answers to Persian questions.
const NOTE = 'Sample prices for a demo. Give the visitor the total, in the language the visitor wrote in.';

export interface RequestedItem {
  id: string;
  quantity: number;
}

export interface Range {
  low: number;
  high: number;
}

export interface EstimateLine extends Range {
  id: string;
  name: string;
  unit: Unit;
  quantity: number;
}

export interface Estimate {
  currency: 'USD';
  note: string;
  lines: EstimateLine[];
  subtotal: Range;
  contingencyPercent: number;
  contingency: Range;
  total: Range;
}

// A request the estimator refuses. The message is written for the model, which reads it and can correct its call.
export class EstimateError extends Error {}

function lineOf({ id, quantity }: RequestedItem): EstimateLine {
  const item = CATALOG.find((entry) => entry.id === id);
  if (!item) {
    throw new EstimateError(`Unknown work item "${id}". Call list_work_items for the ids this estimator can price.`);
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new EstimateError(`The quantity of "${id}" must be more than zero.`);
  }
  if (item.unit === 'each' && !Number.isInteger(quantity)) {
    throw new EstimateError(`"${id}" is counted in whole pieces, so ${quantity} is not a valid quantity.`);
  }
  if (quantity > item.maxQuantity) {
    throw new EstimateError(
      `${quantity} ${item.unit} of "${id}" is more than one home plausibly needs (${item.maxQuantity}). `
      + 'Ask the visitor to confirm the measurement.',
    );
  }
  return {
    id, name: item.name, unit: item.unit, quantity,
    low: Math.round(item.low * quantity),
    high: Math.round(item.high * quantity),
  };
}

function sum(ranges: Range[]): Range {
  return ranges.reduce<Range>((total, { low, high }) => ({ low: total.low + low, high: total.high + high }), { low: 0, high: 0 });
}

/** `ignored` names what the model sent besides ids and quantities, such as a price. The note tells the model. */
export function estimate(items: RequestedItem[], ignored: readonly string[] = []): Estimate {
  if (items.length === 0) {
    throw new EstimateError('Give at least one work item.');
  }
  const repeated = items.find(({ id }, index) => items.findIndex((other) => other.id === id) !== index);
  if (repeated) {
    throw new EstimateError(`"${repeated.id}" is listed twice. Send it once, with the quantities added together.`);
  }
  const lines = items.map(lineOf);
  const subtotal = sum(lines);
  const contingency = {
    low: Math.round((subtotal.low * CONTINGENCY_PERCENT) / 100),
    high: Math.round((subtotal.high * CONTINGENCY_PERCENT) / 100),
  };
  return {
    currency: 'USD',
    note: ignored.length > 0 ? `Ignored ${ignored.join(', ')}: this site sets its own prices. ${NOTE}` : NOTE,
    lines, subtotal,
    contingencyPercent: CONTINGENCY_PERCENT, contingency, total: sum([subtotal, contingency]),
  };
}
