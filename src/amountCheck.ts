// Checks the dollar amounts of an answer. The visitor's own model writes the answer, so the site cannot assume it copied
// the estimator's figures: it may round, add up or make up one. Every amount in the text has to appear in a result of
// estimate_cost, or in what the visitor wrote, such as a budget. The page shows a warning for the others.

const NUMBER = String.raw`\d[\d,]*(?:\.\d+)?`;
const SCALE = String.raw`(?:\s?(?:k|thousand|m|million)\b)?`;
const DASH = String.raw`\s*(?:-|–|—|to|تا)\s*`;
const SIGN = String.raw`(?:US\s?)?\$\s?`;
const WORD = String.raw`\s?(?:dollars?\b|USD\b|دلار|\$(?!\s?\d))`;

// "$4,000", "$4k", "$4,000–6,000", "$4,000 to $6,000", "USD 4,000".
const SIGNED = new RegExp(String.raw`(?:${SIGN}|USD\s?)(${NUMBER}${SCALE})(?:${DASH}(?:${SIGN})?(${NUMBER}${SCALE}))?`, 'gi');
// "4,000 dollars", "4,000 to 6,000 USD", "4,000 $", "۴٬۰۰۰ دلار".
const NAMED = new RegExp(String.raw`(?:(${NUMBER}${SCALE})${DASH})?(${NUMBER}${SCALE})${WORD}`, 'gi');

// Persian and Arabic digits and separators, as an answer in the visitor's language may write them.
function latinDigits(text: string): string {
  return text
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/٬/g, ',')
    .replace(/٫/g, '.');
}

function valueOf(written: string): number {
  const value = Number.parseFloat(written.replaceAll(',', ''));
  if (/(?:k|thousand)$/i.test(written)) {
    return Math.round(value * 1_000);
  }
  return Math.round(/(?:m|million)$/i.test(written) ? value * 1_000_000 : value);
}

/** The dollar amounts a text states, in whole dollars, each once, in the order of the text. */
export function amountsIn(text: string): number[] {
  // Markdown emphasis may sit between the sign and the number, as in $**4,000**.
  const plain = latinDigits(text).replace(/[*_`]/g, '');
  const found = [...plain.matchAll(SIGNED), ...plain.matchAll(NAMED)]
    .sort((one, other) => one.index - other.index)
    .flatMap(([, first, second]) => [first, second])
    .filter((written) => written !== undefined)
    .map(valueOf);
  return [...new Set(found)];
}

// The money of an estimate is in its low and high fields. A quantity is not money: were it counted, an invented $400 would
// pass because the job has 400 sq ft of floor.
const MONEY_FIELDS = new Set(['low', 'high']);

function moneyOf(value: unknown, found: Set<number>): void {
  if (typeof value !== 'object' || value === null) {
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'number' && MONEY_FIELDS.has(key)) {
      found.add(entry);
    } else {
      moneyOf(entry, found);
    }
  }
}

/** The amounts in `answer` that neither the estimator returned nor the visitor wrote. */
export function unsupportedAmounts(answer: string, estimates: readonly unknown[], visitorTexts: readonly string[]): number[] {
  const supported = new Set(visitorTexts.flatMap(amountsIn));
  estimates.forEach((result) => moneyOf(result, supported));
  return amountsIn(answer).filter((amount) => !supported.has(amount));
}
