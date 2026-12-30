// The page: the connection to the visitor's AI, the conversation, and the estimate sheet. The sheet draws what the MCP
// server returned, never what the model wrote, so its figures hold whichever model answers.

import { AiConnect, answeringState, appendAnswer, McpToolSource, WEB_ACCOUNT_NAMES } from '@tensorpass/aiconnect';
import type { ChatMessage, ConnectionState } from '@tensorpass/aiconnect';
import type { Estimate, Range } from '../server/estimate.ts';
import { ask } from './ask.ts';
import './style.css';

const client = new AiConnect({ siteKey: import.meta.env.VITE_TENSORPASS_SITE_KEY });
const tools = new McpToolSource('/api/mcp', 'Remodel estimator');

const connection = document.querySelector<HTMLElement>('#connection')!;
const conversation = document.querySelector<HTMLElement>('#conversation')!;
const suggestions = document.querySelector<HTMLElement>('#suggestions')!;
const form = document.querySelector<HTMLFormElement>('#ask')!;
const input = document.querySelector<HTMLInputElement>('#question')!;
const send = document.querySelector<HTMLButtonElement>('#send')!;
const sheet = document.querySelector<HTMLElement>('#sheet')!;

let history: ChatMessage[] | undefined;
let estimates: Estimate[] = [];
let running: AbortController | undefined;

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const span = ({ low, high }: Range) => `${dollars.format(low)} – ${dollars.format(high)}`;

function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag, props: Partial<HTMLElementTagNameMap[Tag]> = {}, ...children: (Node | string)[]
): HTMLElementTagNameMap[Tag] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function button(label: string, onclick: () => void): HTMLButtonElement {
  return element('button', { type: 'button', onclick }, label);
}

// TensorPass may answer without saying how many free answers are left.
function freeAnswers(left: number | null): string {
  return left === null ? 'You can ask for free. ' : `Free answers left: ${left}. `;
}

function connectionView(state: ConnectionState): (Node | string)[] {
  switch (state.status) {
    case 'checking':
      return ['Looking for AI Wallet…'];
    case 'noWallet': {
      const install = element('a', { href: client.installUrl, target: '_blank', rel: 'noreferrer' }, 'add AI Wallet');
      const accounts = client.webAccounts.map((account) => (
        button(`Sign in with ${WEB_ACCOUNT_NAMES[account]}`, () => void client.signIn(account))));
      const failure = state.signInFailure ? [`The sign in did not go through: ${state.signInFailure.message} `] : [];
      return state.free?.session
        ? [freeAnswers(state.free.left), 'To keep going after that, ', install, ' or sign in. ', ...accounts]
        : [...failure, 'To ask a question, ', install, ' and reload this page, or sign in here. ', ...accounts];
    }
    case 'signingIn':
      return [
        `Finish signing in to ${WEB_ACCOUNT_NAMES[state.account]} in its window. `,
        button('Cancel', () => client.cancelSignIn()),
      ];
    case 'connecting':
      return ['Approve this site in the AI Wallet window.'];
    case 'connected':
      return [`Answers come from your ${state.providerName} account. `, button('Disconnect', () => void client.disconnect())];
    default:
      return [
        state.status === 'error' ? `${state.message} ` : 'Answers run on your own AI account. ',
        button('Connect your AI', () => void client.connect()),
      ];
  }
}

function renderControls(): void {
  const ready = answeringState(client.state) !== null;
  input.disabled = !ready && !running;
  send.disabled = !ready && !running;
  send.textContent = running ? 'Stop' : 'Ask';
  for (const suggestion of suggestions.querySelectorAll('button')) {
    suggestion.disabled = !ready || Boolean(running);
  }
}

function renderSheet(estimate: Estimate): void {
  const rows = estimate.lines.map((line) => element('tr', {},
    element('th', { scope: 'row' }, line.name),
    element('td', {}, `${line.quantity.toLocaleString('en-US')} ${line.unit === 'each' ? '×' : line.unit}`),
    element('td', {}, span(line))));
  const totals = ([
    ['Subtotal', estimate.subtotal],
    [`Contingency, ${estimate.contingencyPercent}%`, estimate.contingency],
    ['Total', estimate.total],
  ] as const).map(([label, range]) => element('tr', { className: label === 'Total' ? 'total' : '' },
    element('th', { scope: 'row', colSpan: 2 }, label), element('td', {}, span(range))));
  sheet.replaceChildren(element('table', {},
    element('caption', {}, 'Priced by the site’s server'),
    element('tbody', {}, ...rows), element('tfoot', {}, ...totals)));
}

function verdict(unsupported: number[], priced: boolean): HTMLElement | null {
  if (unsupported.length > 0) {
    const amounts = unsupported.map((amount) => dollars.format(amount)).join(', ');
    return element('p', { className: 'verdict warning', role: 'alert' },
      `The estimator did not return ${amounts}. Go by the estimate sheet, not by the text above.`);
  }
  return priced
    ? element('p', { className: 'verdict' }, 'Checked: every amount above matches the estimate.')
    : null;
}

async function submit(question: string): Promise<void> {
  const answering = answeringState(client.state);
  if (!answering || running) {
    return;
  }
  running = new AbortController();
  const { signal } = running;
  const steps = element('ul', { className: 'steps' });
  const text = element('p', { className: 'answer', dir: 'auto' });
  text.setAttribute('aria-busy', 'true');
  const turn = element('article', {}, element('h3', { dir: 'auto' }, question), steps, text);
  conversation.append(turn);
  turn.scrollIntoView({ block: 'nearest' });
  input.value = '';
  renderControls();
  let opensStep = false;
  try {
    const result = await ask({
      session: answering.session, tools, question, history, earlierEstimates: estimates, signal,
      onText: (delta) => {
        text.textContent = appendAnswer(text.textContent, delta, opensStep);
        opensStep = false;
      },
      onToolCall: ({ name }) => {
        opensStep = true;
        steps.append(element('li', {}, name === 'estimate_cost' ? 'Pricing the work' : 'Reading the list of work'));
      },
      onEstimate: renderSheet,
    });
    // An account that answers in one piece streams nothing.
    text.textContent ||= result.answer;
    history = result.history;
    estimates = [...estimates, ...result.estimates];
    const note = verdict(result.unsupported, result.estimates.length > 0);
    if (note) {
      turn.append(note);
    }
  } catch (failure) {
    const message = failure instanceof Error ? failure.message : String(failure);
    turn.append(element('p', { className: 'verdict warning', role: 'alert' }, signal.aborted ? 'Stopped.' : message));
  } finally {
    running = undefined;
    text.removeAttribute('aria-busy');
    renderControls();
    input.focus();
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (running) {
    running.abort();
  } else if (input.value.trim()) {
    void submit(input.value.trim());
  }
});

for (const suggestion of suggestions.querySelectorAll('button')) {
  suggestion.addEventListener('click', () => void submit(suggestion.textContent));
}

function renderConnection(state: ConnectionState): void {
  connection.replaceChildren(...connectionView(state));
  renderControls();
}

client.subscribe(renderConnection);
renderConnection(client.state);
