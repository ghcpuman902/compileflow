# CompileFlow

Paste live URLs into a node graph. Agents **factory** tested TypeScript extractors and freeze reusable Spiders — **agentic at build time, deterministic at run time.**

Heritage: **Winner — Best Use of Cursor & Overall**, [tokens& Multiagents Hackathon](https://devpost.com/hackathons) (London, June 2026). Devpost: [devpost.com/software/asdfsad](https://devpost.com/software/asdfsad).

![CompileFlow — node canvas](docs/assets/thumbnail.png)

![Discover → build → Spider](docs/assets/demo.gif)

---

## Quick start (local)

**Requirements:** Node.js 24.x, [pnpm](https://pnpm.io/) 11, Chrome for deep inspect (via agent-browser).

```bash
pnpm install
pnpm exec agent-browser install   # one-time Chrome for deep inspect
cp .env.example .env.local        # fill keys
pnpm dev                          # http://localhost:3121  (you start this)
```

See [`.env.example`](.env.example) for keys and runtime backends (`EXECUTION_BACKEND`, `CODEGEN_BACKEND`, `INSPECT_BACKEND`).

### Demo

1. Open `http://localhost:3121`.
2. Connect URLs → **Discover Factory** → Play.
3. Freeze a **Spider** and re-run — no LLM in the run phase.

---

## Deploy (Vercel)

Project is linked (`manglekuo-s-team/compileflow`). Ops detail: **[`docs/infra/deploy.md`](docs/infra/deploy.md)**.

```bash
pnpm dlx vercel          # preview
pnpm dlx vercel --prod   # production
```

---

## Architecture (short)

```text
Paste URLs → study (agent-browser) → criteria → write TS node
  → test in Sandbox/vm → holdout judge → freeze Spider → run (no LLM)
```

| Doc | Description |
|-----|-------------|
| [`docs/vision.md`](docs/vision.md) | Thesis |
| [`docs/pipeline.md`](docs/pipeline.md) | Canonical pipeline |
| [`docs/architecture.md`](docs/architecture.md) | System layers |
| [`docs/infra/node-factory.md`](docs/infra/node-factory.md) | Factory agent + Sandbox (not Eve) |
| [`docs/infra/deploy.md`](docs/infra/deploy.md) | Vercel link & deploy |
| [`docs/roadmap.md`](docs/roadmap.md) | Backlog (Phase 0 done) |
| [`docs/archive/hackathon/`](docs/archive/hackathon/) | Frozen hackathon notes |

---

## Stack

Next.js 16 · React 19 · TypeScript · Tailwind v4 · shadcn/ui · React Flow · [agent-browser](https://agent-browser.dev) · Vercel AI Gateway · `@vercel/sandbox` · Cursor Agent SDK (legacy fallback) · pnpm

---

## License

No LICENSE file yet — contact the owner before reuse.
