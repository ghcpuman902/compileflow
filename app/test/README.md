# Sponsor Tool Test Lab

Internal pages for validating integrations and pipeline stages before wiring them into the full workspace UI.

## Available tools / stages

- **Discover** — Stage 1: paste URLs, run agent-browser structural discovery, build Document or Collection (Stage 2)
- **ClickHouse** — workflow traces, metrics, and query storage
- **AI Gateway LLM** — build-time schema inference and TypeScript extractor generation via Vercel AI Gateway

## How to use

1. Ensure credentials are set in `.env.local` (see `.env.example`).
2. Open `/test` directly in the browser — these pages are not linked from the landing page.
3. Run each tool's health check or sample query and inspect the JSON response panel.

## Routes

- `/test/discover` — paste URLs → discovery suggestions → pick output family/format → build preview
- `/test/clickhouse`
- `/test/llm`

See [docs/pipeline.md](../../docs/pipeline.md) for the canonical pipeline spec.
