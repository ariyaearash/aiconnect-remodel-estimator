// The site's MCP server, stateless over Streamable HTTP: a new server and transport for each POST. It offers two read
// only tools. list_work_items gives the model the work it may choose from and carries no price. estimate_cost takes ids
// and quantities and returns the priced estimate. No tool takes a price. One sent anyway is ignored, and the result says
// so: refused, a small model often gave up on the estimate and left the visitor without one.

import type { IncomingMessage, ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { CATALOG, ITEM_IDS, ROOMS } from './catalog.ts';
import { estimate, EstimateError } from './estimate.ts';

const range = z.object({ low: z.number(), high: z.number() });
const estimateShape = z.object({
  currency: z.literal('USD'),
  note: z.string(),
  lines: z.array(range.extend({ id: z.string(), name: z.string(), unit: z.string(), quantity: z.number() })),
  subtotal: range,
  contingencyPercent: z.number(),
  contingency: range,
  total: range,
});

const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

export function estimatorServer(): McpServer {
  const server = new McpServer({ name: 'remodel-estimator', version: '0.1.0' });

  server.registerTool('list_work_items', {
    title: 'List work items',
    description: 'Lists the remodeling work this site can price, with the unit each item is measured in. It returns no '
      + 'prices. Use it to choose item ids, then call estimate_cost.',
    inputSchema: z.strictObject({
      room: z.enum(ROOMS).optional().describe('Only the work of this room or trade. Leave it out for everything.'),
    }),
    annotations: READ_ONLY,
  }, ({ room }) => {
    const items = CATALOG.filter((item) => !room || item.room === room)
      .map(({ id, name, room: itemRoom, unit }) => ({ id, name, room: itemRoom, unit }));
    return { content: [{ type: 'text', text: JSON.stringify(items) }] };
  });

  server.registerTool('estimate_cost', {
    title: 'Estimate cost',
    description: 'Prices a list of work items and returns each line, a contingency and the total, as a low and a high '
      + 'figure in US dollars. Send ids and quantities only: the server sets every price.',
    inputSchema: z.looseObject({
      items: z.array(z.looseObject({
        id: z.enum(ITEM_IDS).describe('An id from list_work_items.'),
        quantity: z.number().positive()
          .describe('How much of it, in the unit of the item. Only a figure the visitor gave: if there is none, ask first.'),
      })).min(1).max(ITEM_IDS.length),
    }),
    outputSchema: estimateShape,
    annotations: READ_ONLY,
  }, ({ items, ...besideItems }) => {
    try {
      const extras = items.flatMap(({ id: _id, quantity: _quantity, ...inItem }) => Object.keys(inItem));
      const result = estimate(items, [...new Set([...Object.keys(besideItems), ...extras])]);
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: { ...result } };
    } catch (error) {
      if (error instanceof EstimateError) {
        return { isError: true, content: [{ type: 'text', text: error.message }] };
      }
      throw error;
    }
  });

  return server;
}

// The page calls this server from its own origin. A page on another site gets 403, as the MCP specification asks for
// an Origin the server does not allow. A client outside a browser sends no Origin.
function fromAnotherSite({ headers }: IncomingMessage): boolean {
  if (!headers.origin) {
    return false;
  }
  try {
    return new URL(headers.origin).host !== headers.host;
  } catch {
    return true;
  }
}

export async function handleMcp(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (fromAnotherSite(request)) {
    response.writeHead(403).end();
    return;
  }
  if (request.method !== 'POST') {
    response.writeHead(405, { Allow: 'POST' }).end();
    return;
  }
  const server = estimatorServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  response.on('close', () => void server.close());
  await server.connect(transport);
  await transport.handleRequest(request, response);
}
