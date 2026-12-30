// A whole question through the SDK's conversation loop and the real MCP server, with a scripted model.

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { McpToolSource } from '@tensorpass/aiconnect';
import type { ChatRequest, ProviderSession, ToolCall } from '@tensorpass/aiconnect';
import { handleMcp } from '../server/mcp.ts';
import { ask } from '../src/ask.ts';

const http = createServer((request, response) => void handleMcp(request, response));
let tools: McpToolSource;

before(async () => {
  await new Promise<void>((resolve) => { http.listen(0, '127.0.0.1', resolve); });
  tools = new McpToolSource(`http://127.0.0.1:${(http.address() as AddressInfo).port}/api/mcp`, 'Estimator');
});

after(() => {
  http.closeAllConnections();
  http.close();
});

type Step = string | Omit<ToolCall, 'id'>;

function scripted(...steps: Step[]): ProviderSession & { requests: ChatRequest[] } {
  const requests: ChatRequest[] = [];
  return {
    providerId: 'scripted', model: 'scripted', requests,
    chat: async (request) => {
      requests.push(request);
      const step = steps[requests.length - 1]!;
      if (typeof step === 'string') {
        request.onText?.(step);
        return { message: { role: 'assistant', content: step }, finishReason: 'stop', model: 'scripted' };
      }
      const toolCalls = [{ id: `call-${requests.length}`, ...step }];
      return { message: { role: 'assistant', content: '', toolCalls }, finishReason: 'toolCalls', model: 'scripted' };
    },
  };
}

const FLOOR = { name: 'estimate_cost', arguments: { items: [{ id: 'hardwood-refinish', quantity: 400 }] } };

test('an answer that copies the estimate passes the check', async () => {
  const session = scripted(FLOOR, 'Refinishing comes to $1,760 to $3,520 with contingency.');
  const turn = await ask({ session, tools, question: 'Refinish 400 sq ft' });
  assert.deepEqual(turn.estimates.map(({ total }) => total), [{ low: 1760, high: 3520 }]);
  assert.deepEqual(turn.unsupported, []);
  assert.deepEqual(session.requests[0]!.tools!.map(({ name }) => name), ['list_work_items', 'estimate_cost']);
});

test('an answer that makes up a figure is caught', async () => {
  const turn = await ask({ session: scripted(FLOOR, 'About $2,500.'), tools, question: 'Refinish 400 sq ft' });
  assert.deepEqual(turn.unsupported, [2500]);
});

test('a figure written before the tool call is caught too', async () => {
  const session: ProviderSession = scripted(FLOOR, 'It is $1,760 to $3,520.');
  const { chat } = session;
  session.chat = async (request) => {
    const response = await chat(request);
    return response.message.toolCalls
      ? { ...response, message: { ...response.message, content: 'Usually $900. Let me check.' } } : response;
  };
  assert.deepEqual((await ask({ session, tools, question: 'Refinish 400 sq ft' })).unsupported, [900]);
});

test('a refused call gives no estimate, and the model can correct it', async () => {
  const half = { name: 'estimate_cost', arguments: { items: [{ id: 'toilet', quantity: 0.5 }] } };
  const fixed = { name: 'estimate_cost', arguments: { items: [{ id: 'toilet', quantity: 1 }] } };
  const turn = await ask({ session: scripted(half, fixed, '$385 to $880.'), tools, question: 'One toilet' });
  assert.equal(turn.toolCalls.length, 2);
  assert.equal(turn.estimates.length, 1);
  assert.deepEqual(turn.unsupported, []);
});

test('a later answer may repeat an earlier estimate', async () => {
  const first = await ask({ session: scripted(FLOOR, '$1,760 to $3,520.'), tools, question: 'Refinish 400 sq ft' });
  const second = await ask({
    session: scripted('The total was $1,760 to $3,520.'), tools, question: 'What was the total?',
    history: first.history, earlierEstimates: first.estimates,
  });
  assert.deepEqual(second.unsupported, []);
});

test('an empty answer is an error the page can show', async () => {
  await assert.rejects(ask({ session: scripted(FLOOR, ' '), tools, question: 'Refinish 400 sq ft' }), /without an answer/);
});
