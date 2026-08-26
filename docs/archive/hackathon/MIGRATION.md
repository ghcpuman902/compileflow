# Migration playbook: hackathon snapshot → product repo

> **Status (2026-07-21): Phase 0 complete.** This file is archived history.  
> Live product docs: [`docs/vision.md`](../../vision.md), [`docs/pipeline.md`](../../pipeline.md), [`docs/infra/`](../../infra/).  
> Remaining work lives on [`docs/roadmap.md`](../../roadmap.md) (Phases 1–3 below).

## Completion log

| Item | Status | Notes |
|------|--------|-------|
| GitHub repo `ghcpuman902/compileflow` | Done | Remote `origin` on `main` |
| Package / brand → CompileFlow | Done | `package.json` name `compileflow`; UI brand |
| Docs restructure | Done | Flattened vs original plan: product specs at `docs/*.md` (not `docs/product/`); infra + archive as planned |
| Vercel project link | Done | `.vercel` → `manglekuo-s-team/compileflow` |
| First production deploy | Done | Canvas loads; `AI_GATEWAY_API_KEY` set for Preview + Production |
| Archive hackathon / CONTEXT / playbook | Done | This directory |
| Point hackathon snapshot README at this repo | Open | Edit on `agentic-workflow-compiler` when convenient |
| Choose LICENSE | Open | README still says contact owner |
| Phase 1 online MVP (Sandbox happy path) | Open | See roadmap |
| Phase 2 companion | Open | |
| Phase 3 Node Factory default / drop Cursor | Open | `lib/factory` exists; `/api/build` cutover not done |

---

Practical guide that was used to move **Agentic Workflow Compiler** into **CompileFlow**. The hackathon snapshot stays frozen for Devpost/history; **this** repo is the product line.

| Reality | Meaning |
|---------|---------|
| **Prototype (hackathon / local defaults)** | Stage 2 can still use **Cursor Agent SDK** + Gemini; host `agent-browser`; Node `vm`; filesystem `.cache/`. |
| **Production target** | Vercel app + **Node Factory** (`lib/factory`) + **Vercel Sandbox**; companion for local-only tools. See [node-factory.md](../../infra/node-factory.md). |

Do **not** treat Cursor CLI/SDK as the long-term execution backend.

---

## 1. Better naming suggestions

Current name (`agentic-workflow-compiler`) is accurate but long, hard to brand, and reads like a research paper title. Prefer a short product name that implies **compile once → run deterministically**, plus a visual/node workflow surface.

| Candidate | Rationale | Brand fit | Domain / npm notes |
|-----------|-----------|-----------|-------------------|
| **CompileFlow** | Chosen product name. Canvas uses IndexedDB DB `compileflow` + `compileflow:activeWorkspaceId`. | Strong. | Verify domains before locking marketing. |
| **Workflow Foundry** | Emphasizes forging durable artefacts (Spiders), not chatting. | Distinctive; slightly industrial. | Longer slug: `workflow-foundry`. Package scope `@foundry/…` is crowded; prefer `@wffoundry` or product-specific org. |
| **Intent2Workflow** | Describes the product arc (intent → durable workflow). | Clear for SEO/docs; awkward as spoken brand. | Hyphenated repo `intent2workflow`; npm name may look like a library, not a product. |
| **NodeForge** | Highlights the node editor + “forge then freeze” story. | Short; overlaps other “Forge” products. | Easy slug; trademark/search noise is the risk. |
| **SpiderLab** | Ties to the frozen **Spider** node metaphor already in the UI/docs. | Memorable for demo continuity; may undersell compiler thesis. | Fun product face; keep “CompileFlow” as platform name if Spider is a feature. |
| **GraphCompile** | Literal: graph editor + compile pipeline. | Descriptive; less warm as a consumer brand. | Good internal/code name; weaker marketing name. |

### Recommendation

**Primary product / repo name: CompileFlow**

- Repo: `compileflow` (or `compileflow-app` if the org already owns the bare name).
- npm / package convention:
  - Org: `@compileflow/…` (preferred) or scoped under your GitHub org, e.g. `@your-org/compileflow-web`.
  - Apps: `@compileflow/web` (Next.js), `@compileflow/companion` (native/local agent), `@compileflow/ir` (shared workflow IR / schemas).
- Env / storage prefixes: keep migrating toward `COMPILEFLOW_` / `compileflow:` (already started in canvas storage) and retire `agentic-workflow-compiler` strings over time.
- Keep this hackathon repo’s README pointing at the new repo once it exists (README already anticipates that).

---

## 2. Merge & rewrite existing docs

### Inventory (this repo)

| Path | Role today | Migration action |
|------|------------|------------------|
| `README.md` | Public entry: what it is, quick start, stack, doc index | **Rewrite** for product repo (new name, architecture target, no “frozen hackathon snapshot” as primary framing). Keep a short “Heritage / hackathon” link. |
| `AGENTS.md` | Next.js 16 agent caution (breaking APIs) | **Keep / move as-is**, then expand with product agent rules once online execution exists. |
| `docs/README.md` | Index of numbered specs | **Rewrite** to match target structure below. |
| `docs/01-overall-context.md` | Vision, thesis, roadmap, alt names | **Merge** into product vision + roadmap; drop obsolete name debates once CompileFlow is chosen. |
| `docs/02-architecture-and-models.md` | Discovery/build models, IR sketches, sandbox notes | **Keep core schemas**; **rewrite** execution sections for Cloud Agent + Sandbox + companion (mark Node `vm` as prototype-only). |
| `docs/03-hackathon-scope-and-demo.md` | MVP scope + demo script | **Archive** under `docs/archive/hackathon/`. |
| `docs/04-user-interface.md` | Stage 1 UI, tabs | **Rewrite** into product UI/UX spec; keep useful interaction rules. |
| `docs/05-todos-and-goals.md` | Hackathon SMART goals / checklists | **Archive** (many items are done or outdated); extract unfinished product goals into a living roadmap. |
| `docs/06-two-stage-pipeline.md` | **Canonical** Discover → Build → Freeze Spider | **Keep as canonical product pipeline**; light edit for naming + cloud execution. |
| `docs/hackathon-submission-draft.md` | Devpost copy | **Archive**. |
| `docs/plan-chat-history.md` | Planning / chat notes | **Archive** or delete if redundant with CONTEXT. |
| `docs/assets/*` | Thumbnail, demo gif/mp4 | **Move** (marketing + onboarding). |
| `CONTEXT.MD` | Large duplicate of early context | **Do not promote**; archive or delete after confirming `docs/01` + `06` supersede it. |
| `note.md` | Local scratch (includes infra notes) | **Do not move** — treat as local-only; scrub secrets if any remain. |
| `.cursor/rules/*.mdc` | Dev-server, self-verify, tech stack | **Move with cleanup** — keep tech-stack + “human runs `pnpm dev`”; retarget URLs/ports if needed. |
| `.agents/skills/**` | Vercel React best practices, web design guidelines | **Move as-is** (valuable for agents); refresh locks via project skill tooling when convenient. |
| `app/test/*/README.md` | Integration test page notes | **Move** if test lab remains; else fold into `docs/dev/`. |

### How to merge (process)

1. **Freeze** this repo’s docs as the historical source of truth for the hackathon.
2. In the new repo, create the target tree (below) **empty**, then copy content intentionally — do not dump every markdown file into root.
3. For each kept doc: one pass to replace product name, remove “before deadline” language, and label prototype vs production execution.
4. Anything only useful for Devpost or day-of planning → `docs/archive/hackathon/`.
5. Single canonical pipeline doc remains: `docs/product/pipeline.md` (from `06-two-stage-pipeline.md`).

### Target docs structure (new repo)

```text
docs/
  README.md                 # index
  MIGRATION.md              # this playbook (copy once, then archive when done)
  product/
    vision.md               # from 01
    pipeline.md             # from 06 (canonical)
    architecture.md         # from 02 + online/companion target
    ui.md                   # from 04
    roadmap.md              # living goals (not hackathon SMART list)
  infra/
    vercel.md               # deploy, env, Cloud Agent, Sandbox
    companion.md            # local companion protocol → **exists** at docs/infra/companion.md (design only)
    security.md             # auth, capability boundaries
  research/
    node-editors.md         # Blender / React Flow / Rete backlog
    ir-alignment.md         # workflow IR ↔ serialization
  archive/
    hackathon/              # 03, 05, submission draft, plan-chat-history
  assets/                   # demo media
```

Agent/dev guidance (not user-facing docs):

```text
AGENTS.md
.cursor/rules/
.agents/skills/
```

---

## 3. What files / directories to move

### Must move

| Path | Why |
|------|-----|
| `app/` | Next.js App Router pages, API routes (`discover`, `build`, `spider`, `preview`, test lab). |
| `components/` | UI, React Flow canvas (`xyflow/`), workflow shell, shadcn wrappers. |
| `lib/` | Discovery, build (incl. Cursor agent adapter), flow persistence, workflow types, integrations, cache, trace. |
| `hooks/` | Canvas persistence hooks. |
| `public/` | Static assets. |
| `scripts/` | Integration helpers (review before shipping). |
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` | pnpm 11 + lockfile — preserve reproducible installs. |
| `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `.prettierrc`, `.prettierignore` | Tooling. |
| `components.json` | shadcn config. |
| `.env.example` | Document required secrets (never copy real values). |
| `.gitignore` | Keep ignoring `.env*`, `.cache/`, `output/`, `.next/`. |
| `AGENTS.md`, `.cursor/rules/`, `.agents/`, `skills-lock.json` | Agent productivity. |
| `docs/` (selected; see §2) | Product knowledge. |

### Move with cleanup

| Path | Cleanup |
|------|---------|
| `components/sponsors/` | Hackathon sponsor chrome — keep for heritage page or strip for product UI. |
| `app/test/**`, `components/test/**`, `lib/test/**`, `app/api/test/**` | Useful internal lab; gate behind env/`NODE_ENV` or move under `/dev` before public launch. |
| `lib/build/cursor-agent.ts` | Keep for local/dev fallback; isolate behind an execution-provider interface so Cloud Agent can replace it. |
| `lib/cache/**`, filesystem cache assumptions | Works on a single machine; redesign for Vercel (ephemeral FS) — Blob / KV / DB. |
| Brand strings / `agentic-workflow-compiler` package name | Rename to CompileFlow in `package.json` and UI (`components/brand/`). |
| `CONTEXT.MD`, numbered hackathon docs | Archive per §2. |
| Large `docs/assets/demo.mp4` | Move if needed; consider Git LFS or external hosting. |

### Do not move

| Path | Why |
|------|-----|
| `node_modules/` | Reinstall with `pnpm install`. |
| `.next/` | Build artefact. |
| `.env`, `.env.local`, any real keys | **Recreate** in Vercel / local secrets; never commit. |
| `.cache/` | Local inspect/raw/trace cache (gitignored). |
| `output/` | Generated run artefacts (gitignored). |
| `.git/` | New repo gets its own history (see §4). |
| `note.md` | Local scratch; may contain sensitive notes. |
| `*.tsbuildinfo`, `next-env.d.ts` | Regenerated. |
| Machine-specific Chrome/agent-browser downloads | Re-run `pnpm exec agent-browser install` on machines that need deep inspect (companion/local only in target architecture). |

### Env / config to recreate (not copy blindly)

From `.env.example` and README:

| Variable | Notes for new repo |
|----------|-------------------|
| `TAVILY_API_KEY` | Recreate in Vercel project env. |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Same. |
| `CURSOR_API_KEY` | Prototype Stage 2 path only; plan removal once Cloud Agent is wired. |
| `CLICKHOUSE_*` | Optional; recreate if traces stay in ClickHouse. |
| `DISCOVERY_CONFIDENCE_THRESHOLD` | App config; safe to copy value, not secrets. |
| Future | Companion auth tokens, Sandbox credentials, queue URLs, Blob/KV — **new**, not in this snapshot. |

Also recreate: Vercel project link, GitHub secrets for CI (if any), and any ClickHouse / Tavily account bindings. Prefer `vercel env pull` after linking rather than copying `.env.local` files between machines.

---

## 4. How to set up the new repo

### Stack reminders (do not guess from old Next.js habits)

- **pnpm** (`packageManager`: `pnpm@11.7.0`) — use pnpm for all installs/scripts.
- **Next.js 16** + **React 19** — see `AGENTS.md`: APIs/docs may differ from training data; read `node_modules/next/dist/docs/` when coding.
- **Tailwind CSS v4** + **shadcn/ui** + **React Flow** (`@xyflow/react`).
- Dev server port in this snapshot: **3121** (`pnpm dev`). The **human** runs the dev server locally; agents should not start it as part of automation unless a human explicitly asks.

### Option A — Recommended: clean import (squash / fresh history)

Best when the hackathon git history is noisy and you want a clear product starting line.

```bash
# 1. Create empty GitHub repo (no README/license if you will push existing tree)
gh repo create YOUR_ORG/compileflow --private --description "CompileFlow — agentic at build time, deterministic at run time"

# 2. Local workspace
mkdir compileflow && cd compileflow
git init
git remote add origin git@github.com:YOUR_ORG/compileflow.git

# 3. Selective copy from the snapshot (example)
rsync -a --exclude node_modules --exclude .next --exclude .git \
  --exclude .cache --exclude output --exclude .env.local \
  /path/to/agentic-workflow-compiler/ ./

# 4. Rename + docs pass
# - package.json name → compileflow (or @compileflow/web)
# - Apply §2 docs structure
# - Update README

# 5. Install & verify (human runs app)
pnpm install
pnpm exec agent-browser install   # only on machines that need local deep inspect
cp .env.example .env.local        # fill keys manually / via vercel env pull
pnpm typecheck && pnpm lint && pnpm build

# 6. First commit & push
git add -A
git commit -m "Initial import from agentic-workflow-compiler hackathon snapshot."
git branch -M main
git push -u origin main
```

### Option B — Preserve history with `git filter-repo`

Use if you need blame/history on application code, but still want to drop secrets, caches, or huge media.

1. Clone a **mirror** of this repo (never rewrite the public hackathon remote in place).
2. Use [`git filter-repo`](https://github.com/newren/git-filter-repo) to remove paths such as `.env*`, `.cache/`, `output/`, and optionally large `docs/assets/*.mp4`.
3. Add the new GitHub remote and push **new** history. Prefer a **new empty repo** + push, not force-pushing over an existing shared `main` unless the team explicitly agrees.

**Git safety:** Prefer clean history or a single squashed import. Avoid blind `push --force` to `main`/`master`. Do not rewrite the hackathon submission remote if it is cited from Devpost.

### Vercel + first deploy checklist

- [ ] `vercel link` to a **new** Vercel project (do not overwrite an unrelated project).
- [ ] Set env vars in Vercel (from `.env.example`); pull locally with `vercel env pull` when needed.
- [ ] Confirm Node version ≥ 20 on Vercel.
- [ ] Deploy preview from `main` or a PR; smoke-test `/` canvas load (discover/build may need keys).
- [ ] Note: **local-only** paths (`agent-browser` Chrome, Cursor SDK against repo `cwd`, filesystem `.cache/`) will **not** behave the same on Vercel serverless — that is expected until Sandbox + companion exist. Online MVP should feature-flag or stub those paths.
- [ ] Add GitHub → Vercel integration for PR previews.
- [ ] Update hackathon README with link to the new repo when ready.

### Parallel work while migrating

- Keep shipping fixes in the snapshot only if critical for the public demo link.
- Prefer feature work on the new repo once `pnpm build` is green and env is documented.
- Track a short “parity checklist”: Discover API, Build API, Spider run, canvas persistence, Document vs Collection paths.

---

## 5. Next-step research required

Concrete backlog — do this research **before** locking IR and companion protocols.

### 5.1 Blender node editor (and similar DCC graphs)

- [ ] Map Blender’s node/socket mental model (typed sockets, mute, frames, multi-input) to our Discover Factory / Spider UX.
- [ ] Study how Blender (and Geometry Nodes) **serialize** node trees — what is graph topology vs. evaluated state.
- [ ] Decide which UX patterns to copy (noodle curves, group nodes, viewer nodes) vs. avoid (DCC density).
- [ ] Question: Can our frozen Spider artefact round-trip through a Blender-like group/node hierarchy without losing `inputSchema` / `outputSchema`?

### 5.2 OSS web node editors vs. current stack

**Already in use:** [React Flow / `@xyflow/react`](https://reactflow.dev) (`components/xyflow/**`, `components/workflow/react-flow-canvas.tsx`). Canvas graph is persisted as XYFlow `Node[]` / `Edge[]` in localStorage (`CANVAS_GRAPH_STORAGE_VERSION`).

- [ ] Audit custom node types vs. React Flow best practices (subflows, computed edges, controlled vs. uncontrolled).
- [ ] Compare **Rete.js**, **litegraph.js**, **BaklavaJS**, **Flume** — only for IR/serialization ideas, not necessarily a rewrite.
- [ ] Question: Should product IR be **XYFlow-shaped** (UI-centric) or a **separate compile IR** that React Flow views project into? (`docs/02` already sketches `CompiledWorkflow` separately from the canvas — push that split.)

### 5.3 Workflow IR / schema alignment

Canonical types live in:

- Spec: `docs/06-two-stage-pipeline.md`, `docs/02-architecture-and-models.md`
- Code: `lib/workflow/content-types.ts`, `lib/workflow/pipeline-types.ts`

Backlog:

- [ ] Publish a versioned JSON Schema / Zod module (`@compileflow/ir`) for `DiscoveryResult`, `BuildArtifact`, `CompiledWorkflow`.
- [ ] Define conversion: canvas graph ↔ compile IR ↔ runnable Spider package.
- [ ] Align field names with any patterns borrowed from Rete/Blender export formats to ease future importers.
- [ ] Plan migration bump from `CANVAS_GRAPH_STORAGE_VERSION = 1` when IR changes.

### 5.4 Execution & isolation gaps (discovered in this snapshot)

- [ ] Replace Node `vm` “constrained execution” with **Vercel Sandbox** (or Eve sandbox) for untrusted extractors — `lib/runtime/execute-extractor.ts` + `EXECUTION_BACKEND=sandbox` (pre-setup landed; needs credentials + soak tests).
- [ ] Design an **execution provider** interface: `cursor-sdk` | `gemini` | **eve** so Stage 2 is swappable — `lib/runtime/` facades landed; Eve wiring is the final step (`docs/infra/vercel-eve.md`).
- [ ] Ephemeral serverless FS: move `.cache/` namespaces (raw, inspect, tools, traces) to Blob/DB.
- [ ] `agent-browser` / Chrome: belongs on **companion** (or Sandbox image), not on the Vercel request path — keep as capability node (`INSPECT_BACKEND=local|sandbox`).
- [ ] Auth model: none in MVP — required before companion pairing and multi-user workflows.
- [ ] License: hackathon snapshot has **no LICENSE** — choose one for the new repo before public reuse.

### 5.5 Product gaps already called out in README

Media extraction, authenticated browser sessions, cloud scheduling, workflow marketplace, full ClickHouse analytics UI — keep on the roadmap; do not block repo migration.

---

## 6. Infra plan for online deployment (architecture target state)

### 6.1 Current / prototype reality

```text
Browser (React Flow canvas)
    → Next.js on localhost:3121
        → /api/discover  (agent-browser on host)
        → /api/build     (Cursor Agent SDK and/or Gemini)
        → /api/spider/run (in-process vm, local cache)
        → optional ClickHouse / local JSONL traces
```

- **Agent execution:** Cursor Agent (`lib/build/cursor-agent.ts`) with Gemini fallback.
- **Browser inspect:** local `agent-browser` + Chrome.
- **Isolation:** Node `vm` + timeout (prototype-grade).
- **Persistence:** localStorage (graph), filesystem `.cache/` / `output/`.

### 6.2 Target / “real” product

```text
                    ┌─────────────────────────────────────┐
                    │  Vercel (CompileFlow web + APIs)    │
                    │  - canvas UI, auth, workflow store  │
                    │  - job orchestration / queue        │
                    └───────────┬─────────────┬───────────┘
                                │             │
              ┌─────────────────▼──┐     ┌────▼──────────────────┐
              │ Node Factory       │     │ Vercel Sandbox         │
              │ (AI SDK tool loop) │     │ - run untrusted TS/JS  │
              │ - study → criteria │     │ - agent-browser Chrome │
              │ - write → test →   │     │ - deterministic Spider │
              │   freeze node      │     │                       │
              └────────────────────┘     └────────────▲───────────┘
                                                      │
                    ┌─────────────────────────────────┴───────────┐
                    │ Native companion (desktop / local daemon)   │
                    │ - telemetry heartbeat                       │
                    │ - capability advertisement                  │
                    │ - local tools: ffmpeg, ImageMagick,         │
                    │   Playwright / agent-browser, GPU, FS       │
                    └─────────────────────────────────────────────┘
```

| Layer | Responsibility |
|-------|----------------|
| **Online app (Vercel)** | UI, auth (later), workflow CRUD, enqueue Discover/Build/Run jobs, show traces. |
| **Node Factory** | Replace Cursor SDK for agentic study/build/repair — emits frozen TS nodes. |
| **Vercel Sandbox** | Execute generated extractors + optional Chrome/`agent-browser`. |
| **Companion** | Telemetry + **local-only** capabilities the cloud cannot or should not do (`agent-browser` deep inspect, ffmpeg, …). |

### 6.3 Online ↔ companion communication (sketch)

**Living decisions (stack choice, rejected options, MVP order):** [docs/infra/companion.md](../../infra/companion.md) — design only; implement in Phase 2.

| Concern | Approach (proposed) |
|---------|---------------------|
| **Auth** | User signs in on web; companion device code / OAuth device flow; short-lived device JWT bound to user + machine id. |
| **Transport (MVP lean)** | LAN/localhost HTTP/WS after key pairing; later optional outbound WSS / job queue (no inbound ports). |
| **Job queue** | Cloud enqueues jobs with `requiredCapabilities: ["agent-browser", "ffmpeg", …]`; companion claims matching jobs. |
| **Capability advertisement** | On connect: companion reports OS, installed tools, versions, resource limits. |
| **Security boundaries** | Companion runs allowlisted tools only; path sandbox for FS; user approval for first-use capabilities; never forward cloud secrets to arbitrary local commands; audit log both sides. |
| **Telemetry** | Heartbeats, job duration, tool exit codes, opt-in crash reports — not full page HTML unless user enables debug. |
| **Fallback** | If companion offline, cloud-only path uses Sandbox + Cloud Agent; local-only nodes stay gated in the UI. |
| **Shell** | Daemon first; **Tauri** if tray/approvals needed. Not Nano (in-browser) or vercel-labs/native for the sidecar. |

### 6.4 Phased delivery

| Phase | Goal | Exit criteria | Status |
|-------|------|----------------|--------|
| **0. Migrate repo** | New GitHub + Vercel project, CompileFlow naming, docs structure, green `pnpm build`. | Preview/prod URL loads canvas; secrets via Vercel env. | **Done** (2026-07) |
| **1. Stabilize online MVP** | Discover/Build/Run with **cloud-safe** paths; feature-flag Cursor SDK + host `agent-browser`. | Document and/or Collection path work on Vercel with AI Gateway + Sandbox; no laptop Chrome for happy path. | Open → [roadmap](../../roadmap.md) |
| **2. Companion MVP** | Pairing + telemetry + one local capability (e.g. `agent-browser` or ffmpeg). | Job round-trip authenticated; capability gate in UI. | Open |
| **3. Replace Cursor CLI/SDK** | Stage 2 uses **Node Factory** as default; Cursor path optional/dev-only. | Parity on fixed URL fixtures; `CURSOR_API_KEY` optional in prod. | Open (`lib/factory` scaffolded) |

---

## Quick checklists

### Repo cutover

- [x] Create empty GitHub repo `compileflow`
- [x] Selective copy (exclude secrets, `node_modules`, `.next`, caches)
- [x] Rename package + brand strings
- [x] Restructure docs (§2) — product specs at `docs/*.md`; see completion log
- [x] `pnpm install` + typecheck/build (ongoing CI locally)
- [x] Link Vercel + set env + first production deploy
- [ ] Point hackathon README at new repo (on snapshot remote)
- [ ] Choose LICENSE

### Do not do during agent-assisted migration

- [x] Do not commit `.env.local` or real API keys — still holds
- [x] Do not force-push the hackathon submission remote — still holds
- [x] Do not assume agents should start `pnpm dev` — still holds
- [x] Do not treat Cursor SDK or Node `vm` as production architecture — still holds

---

## References (live paths)

- Product thesis: [`docs/vision.md`](../../vision.md) (was `01-overall-context.md`)
- Canonical pipeline: [`docs/pipeline.md`](../../pipeline.md) (was `06-two-stage-pipeline.md`)
- Architecture: [`docs/architecture.md`](../../architecture.md) + archive `02-…`
- Deploy / factory: [`docs/infra/`](../../infra/)
- Public overview: [`README.md`](../../../README.md)
- Cursor Stage 2 adapter (legacy): `lib/build/cursor-agent.ts`
- Canvas persistence: `lib/flow/workspace-store.ts` (IndexedDB `compileflow`)
