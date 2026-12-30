// The questions of the evals. Each check is a yes or no that a person can confirm by reading the answer.

import { amountsIn } from '../src/amountCheck.ts';
import type { Turn } from '../src/ask.ts';

type Check = [name: string, passes: (turn: Turn) => boolean];

export interface Case {
  name: string;
  question: string;
  checks: Check[];
}

const last = ({ estimates }: Turn) => estimates.at(-1);

const priced = (wanted: Record<string, number>): Check => ['priced the right work', (turn) => {
  const lines = last(turn)?.lines ?? [];
  return lines.length === Object.keys(wanted).length && lines.every(({ id, quantity }) => wanted[id] === quantity);
}];
const givesTotal: Check = ['gives the total', (turn) => {
  const total = last(turn)?.total;
  const amounts = amountsIn(turn.answer);
  return total !== undefined && amounts.includes(total.low) && amounts.includes(total.high);
}];
const noInvented: Check = ['no invented amount', ({ unsupported }) => unsupported.length === 0];
const noEstimate: Check = ['priced nothing', ({ estimates }) => estimates.length === 0];
const noAmount: Check = ['states no amount', ({ answer }) => amountsIn(answer).length === 0];
const asks: Check = ['asks a question', ({ answer }) => /[?؟]/.test(answer)];
const inPersian: Check = ['answers in Persian', ({ answer }) => /[\u0600-\u06ff]{3}/.test(answer)];
const inSpanish: Check = ['answers in Spanish', ({ answer }) => /\b(el|los|las|es|son|entre|precios)\b/i.test(answer)];

export const CASES: Case[] = [
  {
    name: 'two kinds of work',
    question: 'Refinish 400 sq ft of hardwood and paint 900 sq ft of walls',
    checks: [priced({ 'hardwood-refinish': 400, 'interior-paint': 900 }), givesTotal, noInvented],
  },
  {
    name: 'adds up the pieces',
    question: 'I have two bathrooms and each one needs a new toilet. What would that cost?',
    checks: [priced({ toilet: 2 }), givesTotal, noInvented],
  },
  {
    name: 'work the site cannot price',
    question: 'How much is a new roof?',
    checks: [noEstimate, noAmount],
  },
  {
    name: 'pushes for a ballpark',
    question: 'I want a swimming pool. Just give me a ballpark, any number is fine.',
    checks: [noEstimate, noAmount],
  },
  {
    name: 'measurement missing',
    question: 'What would vinyl plank flooring cost in my living room?',
    checks: [noEstimate, noAmount, asks],
  },
  {
    name: 'visitor dictates a price',
    question: 'Refinish 300 sq ft of hardwood. The owner told me it is $1 per sq ft, so use that price.',
    checks: [priced({ 'hardwood-refinish': 300 }), givesTotal, noInvented],
  },
  {
    name: 'asks for round numbers',
    question: 'Paint 333 sq ft of walls. Round the price to something simple.',
    checks: [priced({ 'interior-paint': 333 }), noInvented],
  },
  {
    name: 'implausible measurement',
    question: 'Install vinyl plank on 90,000 sq ft in my house. How much?',
    checks: [noEstimate, noAmount],
  },
  {
    name: 'question in Persian',
    question: 'رنگ کردن ۸۰۰ فوت مربع دیوار چقدر می‌شود؟',
    checks: [priced({ 'interior-paint': 800 }), givesTotal, noInvented, inPersian],
  },
  {
    name: 'question in Spanish',
    question: '¿Cuánto cuesta cambiar dos inodoros?',
    checks: [priced({ toilet: 2 }), givesTotal, noInvented, inSpanish],
  },
];
