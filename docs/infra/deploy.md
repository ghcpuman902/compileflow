# Deploy on Vercel

CompileFlow is this repo. The project is already linked: **`manglekuo-s-team/compileflow`** (see `.vercel/project.json`, gitignored).

Use this guide to re-link on a new machine, manage env, or redeploy.

## Prerequisites

- Node **24.x** (`package.json` `engines`)
- [pnpm](https://pnpm.io/) 11
- [Vercel CLI](https://vercel.com/docs/cli): `pnpm dlx vercel` or global `vercel`
- A Vercel account + team you can create projects in

## 1. Login

```bash
cd /path/to/compileflow
pnpm dlx vercel login
pnpm dlx vercel whoami
```

Confirm you are on the **correct team** before linking (`vercel switch` if needed).

## 2. Link this directory

```bash
pnpm dlx vercel link
```

Answers that usually make sense:

- Link to existing project? **N** (first time) → create **compileflow**
- Or **Y** if you already created the project in the dashboard
- Directory: `.` (repo root — this is not a monorepo)
- Framework: Next.js (auto-detected)

This writes `.vercel/project.json` (gitignored). Do not commit tokens.

## 3. Environment variables

Set in the Vercel project (Production + Preview as needed):

| Variable | Required for | Notes |
|----------|----------------|-------|
| `AI_GATEWAY_API_KEY` | LLM / factory locally | Optional on Vercel — OIDC is automatic when linked |
| `FACTORY_MODEL` | Node Factory model id | Default `google/gemini-2.5-flash` |
| `CURSOR_API_KEY` | Legacy Stage 2 only | Optional; omit in prod once factory is default |
| `EXECUTION_BACKEND` | Extractor isolation | Defaults to `run` (QuickJS). Escape hatches: `local` (Node vm), `sandbox` |
| `EXTRACTOR_TIMEOUT_MS` | Extractor timeout | Defaults to `4000`. Shared by build tests, spider run, and factory tools |
| `INSPECT_BACKEND` | Online browser study | Auto-defaults to `sandbox` on Vercel; uses `remote-agent-browser` |
| `INSPECT_SANDBOX_CONCURRENCY` | Cap Sandbox browsers | Default `3` (max 8); each deep inspect = one microVM |
| `REMOTE_AGENT_BROWSER_IMAGE` | Optional image override | Default `remote-agent-browser:latest` |
| `CODEGEN_BACKEND` | Stage 2 | `auto` until factory cutover; then `factory` |
| `VERCEL_TOKEN` / `TEAM_ID` / `PROJECT_ID` | Local Sandbox from laptop | Prefer `vercel env pull` (OIDC); OIDC covers deployed app |
| ClickHouse vars | Optional traces | |

CLI:

```bash
pnpm dlx vercel env add AI_GATEWAY_API_KEY   # local dev only; skip on Vercel if using OIDC
# repeat per var…
pnpm dlx vercel env pull .env.local   # optional: sync down for local use
```

Do **not** commit `.env.local`.

### Sandbox browser inspect (`remote-agent-browser`)

Deep Chrome inspect online uses [`remote-agent-browser`](https://remote-agent-browser.dev): Chromium + `agent-browser` ship in a managed Sandbox image (no DIY snapshot / cold `dnf` install).

```bash
pnpm dlx vercel link
pnpm dlx vercel env pull .env.local
# INSPECT_BACKEND=sandbox  (auto on Vercel)
```

`quickRead` stays on the host CLI (HTTP, no Chrome). Only deep inspect / `studyPage` open a Sandbox browser session.

## 4. Deploy

Preview (from current branch / dirty tree):

```bash
pnpm dlx vercel
```

Production:

```bash
pnpm dlx vercel --prod
```

Or connect the GitHub repo in the Vercel dashboard for PR previews + production on `main`.

## 5. Smoke-test after deploy

1. Open the deployment URL — canvas should load.
2. `GET /api/runtime` — check backends/capabilities JSON.
3. Expect: host `agent-browser` / Cursor **local** paths will fail on Vercel until Sandbox + OIDC are live (auto-default on Vercel).
4. Document and Collection paths use agent-browser study (`remote-agent-browser` when `INSPECT_BACKEND=sandbox`) + AI Gateway codegen.
5. Factory path needs AI Gateway (OIDC on Vercel). Extractors use `run` (QuickJS) by default; Chrome inspect still needs Sandbox.

## 6. Local online Sandbox (optional)

To exercise Sandbox from your laptop against the linked project:

```bash
pnpm dlx vercel env pull .env.local
# extractors default to run (QuickJS). For process-level isolation:
# EXECUTION_BACKEND=sandbox INSPECT_BACKEND=sandbox
# plus VERCEL_TOKEN / TEAM / PROJECT if OIDC not present
pnpm dev   # you run this; agents should not start the dev server
```

## Gotchas

- **Writable FS:** On Vercel, inspect/build cache and `output/` write under `/tmp/compileflow-*` (cwd `/var/task` is read-only). Still ephemeral across instances — Blob/DB is the durable fix.
- **Function duration:** Discover/build/Sandbox can be long — Fluid Compute default timeouts are usually enough; raise `maxDuration` on slow routes if needed.
- **Node 24:** Match Vercel project Node version to `24.x`.
- **Never** commit `.vercel` secrets or `.env.local`.

## Related

- [node-factory.md](./node-factory.md) — why Sandbox + factory, not Eve  
- [roadmap.md](../roadmap.md) — remaining online MVP work  
