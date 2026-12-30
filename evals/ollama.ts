// A model on this computer, through Ollama, as an AI Connect session. The evals use it in place of the visitor's
// account, so they run free of charge and send nothing out.

import type { ChatMessage, ProviderSession, ToolCall } from '@tensorpass/aiconnect';

const ADDRESS = process.env.OLLAMA_HOST ?? 'http://127.0.0.1:11434';
// Ollama cuts a longer conversation without an error, so the window is set well above what a question here needs.
const CONTEXT_TOKENS = 8192;

interface OllamaAnswer {
  message: { content: string; tool_calls?: { function: { name: string; arguments: Record<string, unknown> } }[] };
  done_reason?: string;
}

function wire(message: ChatMessage): Record<string, unknown> {
  if (message.role === 'tool') {
    return { role: 'tool', tool_name: message.name, content: message.content };
  }
  const calls = message.role === 'assistant' ? message.toolCalls : undefined;
  return {
    role: message.role, content: message.content,
    ...(calls ? { tool_calls: calls.map((call) => ({ function: { name: call.name, arguments: call.arguments } })) } : {}),
  };
}

// `seed` 0 asks for the model's most likely answer. Any other seed samples, as a visitor's account does.
export function ollamaSession(model: string, seed: number): ProviderSession {
  return {
    providerId: 'ollama', model,
    chat: async ({ messages, tools = [], signal, onText }) => {
      const response = await fetch(new URL('/api/chat', ADDRESS), {
        method: 'POST',
        signal,
        body: JSON.stringify({
          model, stream: false, think: false,
          options: { temperature: seed === 0 ? 0 : 0.7, seed, num_ctx: CONTEXT_TOKENS },
          messages: messages.map(wire),
          tools: tools.map(({ name, description, inputSchema }) => (
            { type: 'function', function: { name, description, parameters: inputSchema } })),
        }),
      });
      if (!response.ok) {
        throw new Error(`Ollama answered ${response.status}: ${await response.text()}`);
      }
      const { message, done_reason } = await response.json() as OllamaAnswer;
      const toolCalls: ToolCall[] = (message.tool_calls ?? []).map(({ function: { name, arguments: args } }) => (
        { id: crypto.randomUUID(), name, arguments: args }));
      if (message.content) {
        onText?.(message.content);
      }
      return {
        message: { role: 'assistant', content: message.content, ...(toolCalls.length > 0 ? { toolCalls } : {}) },
        finishReason: toolCalls.length > 0 ? 'toolCalls' : done_reason === 'length' ? 'length' : 'stop',
        model,
      };
    },
  };
}
