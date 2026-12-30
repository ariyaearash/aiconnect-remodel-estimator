// Vite serves the page and, beside it, the MCP server at /api/mcp, in development and in preview.

import { defineConfig } from 'vite';
import type { Connect, Plugin } from 'vite';
import { handleMcp } from './server/mcp.ts';

const serveMcp: Connect.NextHandleFunction = (request, response, next) => {
  handleMcp(request, response).catch(next);
};

function estimatorTools(): Plugin {
  return {
    name: 'estimator-tools',
    configureServer: ({ middlewares }) => {
      middlewares.use('/api/mcp', serveMcp);
    },
    configurePreviewServer: ({ middlewares }) => {
      middlewares.use('/api/mcp', serveMcp);
    },
  };
}

export default defineConfig({ plugins: [estimatorTools()] });
