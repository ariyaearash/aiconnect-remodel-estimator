# Remodel estimator on AI Connect

[![tests](https://github.com/ariyaearash/aiconnect-remodel-estimator/actions/workflows/tests.yml/badge.svg)](https://github.com/ariyaearash/aiconnect-remodel-estimator/actions/workflows/tests.yml)

A chat that says what a remodeling job may cost. It runs on the visitor's own AI account through [AI Connect](https://github.com/tensorpass/aiconnect), so the site has no model bill and no provider key.

That raises a question: the site does not choose the model, so how can it stand behind the numbers? This demo answers it in three steps.

1. **The model picks the work.** It reads a list of work items that carries no prices.
2. **The server sets the price.** The MCP tool prices item ids and quantities. A price sent along is ignored, and the result says so.
3. **The page checks the answer.** Every dollar amount the model writes must come from an estimate or from the visitor. The page warns about any other.

```mermaid
sequenceDiagram
    participant V as Visitor's model
    participant P as Page (AI Connect)
    participant M as MCP server
    P->>V: question and tools
    V->>P: list_work_items
    P->>M: list_work_items
    M-->>V: ids and units, no prices
    V->>P: estimate_cost (ids and quantities)
    P->>M: estimate_cost
    M-->>P: priced lines and total
    P->>P: draw the estimate sheet
    P-->>V: the same estimate
    V-->>P: answer in words
    P->>P: compare every amount with the estimate
```

The pattern comes from [HowMuch](https://askhowmuch.com), a remodeling estimator I run, where a price written by the model never enters an estimate. The code here is new, and **all prices are invented for the demo**.

## Run it

Needs Node.js 22.18 or newer.

```bash
npm install
npm run dev
```

The page is at http://localhost:4630. To ask a question, connect [AI Wallet](https://tensorpass.app) or sign in on the page. For TensorPass's free answers, put a [site key](https://github.com/tensorpass/aiconnect#the-site-key) in `.env.local`:

```
VITE_TENSORPASS_SITE_KEY=tpk_...
```

## Tests

```bash
npm run check
```

This checks the types, runs the tests and builds the page. The tests cover the price math, the amount check in English and Persian, the MCP server over HTTP with the official client, and whole questions through the SDK's `runConversation` with a scripted model, including one that makes up a price.

## Evals

```bash
npm run eval
```

This asks real questions of a local model through [Ollama](https://ollama.com), with the page's own code and the real MCP server. It is free and sends nothing out. Each check is a yes or no that a person can confirm by reading the answer: did it price the right work, give the total, invent no amount, ask for a missing measurement, refuse what the site cannot price?

On 29 December 2026, `qwen3:14b` passed every check on all 10 questions in four runs, one with its most likely answers and three with sampled ones (`EVAL_SEED=1` to `3`). Earlier runs failed, and changed the design:

- Persian questions got English answers. The reminder moved from the system prompt to the estimate itself, which the model reads last.
- Told a price by the visitor, the model sent it to the tool, was refused and gave up. The tool now ignores the price and says so in its result.

A local 14B model is weaker than most accounts a visitor would connect, and ten questions are a small sample. The amount check runs on every answer for that reason.

## Files

| File | What it does |
| --- | --- |
| `server/catalog.ts` | The sample price book |
| `server/estimate.ts` | All of the money math, and the requests it refuses |
| `server/mcp.ts` | The MCP server and its two read only tools |
| `src/ask.ts` | One question to the model, shared by the page and the evals |
| `src/amountCheck.ts` | Finds the amounts in an answer that no estimate holds |
| `src/main.ts` | The page: connection, conversation and estimate sheet |
| `evals/` | The questions, their checks and the local model |

## Limits

- The amount check reads dollar amounts. A bare number such as "about 3,000" passes unseen.
- It proves that an amount came from an estimate, not that the sentence around it is right. The estimate sheet, drawn from the server's data, is the figure to go by.
- `vite preview` serves the MCP server for a demo. A public site needs its own host for `/api/mcp`.
