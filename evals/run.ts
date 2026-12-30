// Asks each question of cases.ts through the page's own `ask` and the real MCP server, and reports every check.
//   npm run eval                     the default model
//   EVAL_MODEL=llama3.1 npm run eval another model Ollama has
//   EVAL_SEED=2 npm run eval         sampled answers, to see how steady the result is

import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { McpToolSource } from '@tensorpass/aiconnect';
import { handleMcp } from '../server/mcp.ts';
import { ask } from '../src/ask.ts';
import { CASES } from './cases.ts';
import { ollamaSession } from './ollama.ts';

const session = ollamaSession(process.env.EVAL_MODEL ?? 'qwen3:14b', Number(process.env.EVAL_SEED ?? 0));
const http = createServer((request, response) => void handleMcp(request, response));
await new Promise<void>((resolve) => { http.listen(0, '127.0.0.1', resolve); });
const tools = new McpToolSource(`http://127.0.0.1:${(http.address() as AddressInfo).port}/api/mcp`, 'Estimator');

let passedCases = 0;
for (const { name, question, checks } of CASES) {
  const started = performance.now();
  try {
    const turn = await ask({ session, tools, question });
    const failed = checks.filter(([, passes]) => !passes(turn)).map(([check]) => check);
    passedCases += failed.length === 0 ? 1 : 0;
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    console.log(`${failed.length === 0 ? 'PASS' : 'FAIL'}  ${name} (${seconds} s)${failed.map((check) => `\n      failed: ${check}`).join('')}`);
    console.log(`      tools: ${turn.toolCalls.map((call) => `${call.name} ${JSON.stringify(call.arguments)}`).join(' | ') || 'none'}`);
    console.log(`      answer: ${turn.answer.replaceAll('\n', ' ')}`);
    if (turn.unsupported.length > 0) {
      console.log(`      the page warns about: ${turn.unsupported.join(', ')}`);
    }
  } catch (error) {
    console.log(`FAIL  ${name}\n      ${error instanceof Error ? error.message : String(error)}`);
  }
}
console.log(`\n${passedCases} of ${CASES.length} questions passed every check, with ${session.model}.`);

http.closeAllConnections();
http.close();
process.exitCode = passedCases === CASES.length ? 0 : 1;
