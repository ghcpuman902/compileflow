# AI Gateway LLM

Orchestration model for planning workflows and drafting TypeScript node code via Vercel AI Gateway.

## Env

- On Vercel: OIDC auth is automatic when the project is linked.
- Locally: `AI_GATEWAY_API_KEY` or `vercel env pull .env.local` after linking.

Optional: `FACTORY_MODEL` (default `google/gemini-2.5-flash`).

## Wrapper

- `lib/integrations/llm.ts` → `askLLM()`

## What it can do

- Generate short orchestration responses
- Draft node specifications and repair suggestions during build time
- Leave the execution path once workflows are compiled (deterministic reruns)

## Test ideas

- "Say hello in exactly 3 words."
- "List 3 fields needed to normalise an event record."
- "Return a one-sentence workflow plan for finding London AI events."

## API route

`POST /api/test/llm`

```json
{
  "prompt": "Say hello in exactly 3 words."
}
```

Model: `google/gemini-2.5-flash` (AI Gateway id)
