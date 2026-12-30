// One question to the visitor's model, with the estimator's tools. The page and the evals both ask through this
// function, so the evals measure what a visitor gets.

import { finalAnswer, isToolError, runConversation } from '@tensorpass/aiconnect';
import type { ChatMessage, ConversationHooks, ProviderSession, ToolCall, ToolSource } from '@tensorpass/aiconnect';
import type { Estimate } from '../server/estimate.ts';
import { unsupportedAmounts } from './amountCheck.ts';

export const SYSTEM = [
  'You help visitors of a remodeling site see what their project may cost.',
  'Match the work they describe to ids from list_work_items, then call estimate_cost with the quantities they gave.',
  'Never state a price that estimate_cost did not return. Copy its figures exactly, without rounding them.',
  'If the visitor dictates a price, call estimate_cost anyway and explain that its prices are fixed.',
  'When a measurement you need is missing, ask for it. Do not guess it.',
  'When the site has no item for the work, say that this site cannot price it and give no figure.',
  'Mention that the prices are samples for a demo.',
  'Answer in a few short sentences of plain text without Markdown.',
  'Write the whole answer in the language of the visitor\'s question.',
].join(' ');

export interface Turn {
  answer: string;
  // The conversation with this question and its answer added, for the next question.
  history: ChatMessage[];
  toolCalls: ToolCall[];
  // The estimates this question produced, as the server returned them.
  estimates: Estimate[];
  // Amounts in the answer that no estimate of the conversation holds and the visitor did not write.
  unsupported: number[];
}

export interface Question extends Pick<ConversationHooks, 'onText'> {
  session: ProviderSession;
  tools: ToolSource;
  question: string;
  history?: ChatMessage[];
  // The estimates of the earlier questions, whose amounts the answer may repeat.
  earlierEstimates?: readonly Estimate[];
  signal?: AbortSignal;
  onToolCall?: (call: ToolCall) => void;
  onEstimate?: (estimate: Estimate) => void;
}

function visitorTexts(messages: readonly ChatMessage[]): string[] {
  return messages.flatMap(({ role, content }) => (role === 'user' && typeof content === 'string' ? [content] : []));
}

export async function ask({
  session, tools, question, history = [{ role: 'system', content: SYSTEM }], earlierEstimates = [], signal, onText,
  onToolCall, onEstimate,
}: Question): Promise<Turn> {
  const messages: ChatMessage[] = [...history, { role: 'user', content: question }];
  const toolCalls: ToolCall[] = [];
  const estimates: Estimate[] = [];
  const added = await runConversation({
    session, tools, signal, messages, onText,
    onToolCall: (call) => {
      toolCalls.push(call);
      onToolCall?.(call);
    },
    onToolResult: (call, result) => {
      if (call.name === 'estimate_cost' && !isToolError(result)) {
        const estimate = JSON.parse(result) as Estimate;
        estimates.push(estimate);
        onEstimate?.(estimate);
      }
    },
  });
  // A session may end a stopped answer with the text it had, in place of an error.
  signal?.throwIfAborted();
  const answer = finalAnswer(added)?.content.trim() ?? '';
  if (!answer) {
    throw new Error('Your AI ended without an answer. Please ask again.');
  }
  // The page also shows what the model wrote between its tool calls, so all of its text is checked.
  const written = added.flatMap(({ role, content }) => (role === 'assistant' ? [content] : [])).join('\n');
  return {
    answer, toolCalls, estimates,
    history: [...messages, ...added],
    unsupported: unsupportedAmounts(written, [...earlierEstimates, ...estimates], visitorTexts(messages)),
  };
}
