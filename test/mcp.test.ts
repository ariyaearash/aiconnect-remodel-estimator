// The MCP server over real HTTP, called by the official client.

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { handleMcp } from '../server/mcp.ts';

const http = createServer((request, response) => void handleMcp(request, response));
const client = new Client({ name: 'test', version: '0' });
let address: string;

interface TextResult {
  isError?: boolean;
  content: { type: string; text: string }[];
  structuredContent?: { total: unknown; note: string };
}

const call = async (name: string, args: Record<string, unknown>) => (
  await client.callTool({ name, arguments: args }) as unknown as TextResult);

before(async () => {
  await new Promise<void>((resolve) => { http.listen(0, '127.0.0.1', resolve); });
  address = `http://127.0.0.1:${(http.address() as AddressInfo).port}/api/mcp`;
  await client.connect(new StreamableHTTPClientTransport(new URL(address)));
});

after(async () => {
  await client.close();
  http.close();
});

test('offers two read only tools, and neither takes a price', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(({ name }) => name), ['list_work_items', 'estimate_cost']);
  assert.ok(tools.every(({ annotations }) => annotations?.readOnlyHint));
  assert.doesNotMatch(JSON.stringify(tools.map(({ inputSchema }) => inputSchema.properties)), /"(price|cost|low|high)"/);
});

test('the list of work holds no price', async () => {
  const { content } = await call('list_work_items', { room: 'floors' });
  const items = JSON.parse(content[0]!.text) as Record<string, unknown>[];
  assert.equal(items.length, 4);
  assert.ok(items.every((item) => Object.keys(item).join() === 'id,name,room,unit'));
});

test('prices the work, with the same estimate as text and as data', async () => {
  const { content, structuredContent } = await call('estimate_cost', { items: [{ id: 'toilet', quantity: 1 }] });
  assert.deepEqual(structuredContent?.total, { low: 385, high: 880 });
  assert.deepEqual(JSON.parse(content[0]!.text), structuredContent);
});

for (const [where, args] of [
  ['in an item', { items: [{ id: 'toilet', quantity: 1, price: 1 }] }],
  ['beside the items', { items: [{ id: 'toilet', quantity: 1 }], price: 1 }],
] as const) {
  test(`ignores a price the model sends ${where}, and says so`, async () => {
    const { isError, structuredContent } = await call('estimate_cost', args);
    assert.ok(!isError);
    assert.deepEqual(structuredContent?.total, { low: 385, high: 880 });
    assert.match(structuredContent!.note, /^Ignored price: this site sets its own prices\./);
  });
}

test('tells the model what is wrong with a quantity', async () => {
  const { isError, content } = await call('estimate_cost', { items: [{ id: 'vinyl-plank', quantity: 90_000 }] });
  assert.equal(isError, true);
  assert.match(content[0]!.text, /confirm the measurement/);
});

test('turns away a page of another site, and any method but POST', async () => {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  const foreign = await fetch(address, { method: 'POST', body, headers: { ...headers, origin: 'https://other.example' } });
  assert.equal(foreign.status, 403);
  const own = await fetch(address, { method: 'POST', body, headers: { ...headers, origin: new URL(address).origin } });
  assert.equal(own.status, 200);
  await own.text();
  assert.equal((await fetch(address)).status, 405);
});
