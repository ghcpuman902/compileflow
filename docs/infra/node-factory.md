# Node Factory — mission & execution architecture

Canonical product reading of CompileFlow after the online/offline rethink.

## Mission (one line)

**An agent that factories tested, sandboxed, reusable TypeScript nodes from live URLs — then steps aside so runs stay deterministic.**

From [vision.md](../vision.md):

> What the Project Is Not: It is not another agent that reasons through every operation forever.  
> Fundamental Principle: Use agents to create durable automation, not to replace deterministic automation where code is sufficient.

**Agentic at build time → deterministic at run time → agentic again only when pages break.**

---

## User flow (authoritative)

Input: **one URL or an array of URLs**.

1. **Study first** — use `agent-browser` (and related tools: snapshot, eval, optional HAR/network) to learn structure before writing code.
2. **Discover** the most important *unique* data shape(s) on the page(s) (semantic entities, not DOM jargon).
3. **Author test criteria** for those pages. If many URLs, pick a small **sample (golden) set**.
4. **Iterate a TS script** that matches the frozen **node tool definition** (`run(input) → records`, self-contained, stateless, no network).
5. **Run against golden tests** in an isolated sandbox; repair until green.
6. **Holdout** — if more URLs remain, run the script on them; a judge step decides whether results still match expectations (repair or accept drift).
7. **Emit** the TS script as a **workflow node** the user can wire and re-run with zero LLM.

Auth: planned later; not required for this path.

---

## Why Eve is *not* the Stage 2 runtime

| Eve is good at | CompileFlow needs |
|----------------|-------------------|
| Durable **chat/session** agents (Slack, HTTP chat, long conversations) | A **batch compile job**: study → criteria → write → test → freeze |
| Agent *is* the product surface | Agent is a **factory**; the product is the frozen node |
| One sandbox as the agent’s bash home | Sandbox for **running untrusted extractors** + optional Chrome; UI stays Next.js |
| Filesystem-first `agent/` app model | Hybrid **Next.js canvas** already owns UX / IR / Spider |

Eve remains useful as **product inspiration** (visual agentic tooling, sandboxed compute ideas — cited in vision). It is the wrong *framework* for “factory of nodes.”

**Do not run `eve init` for Stage 2** unless we later want a separate chat channel *around* the factory (optional).

---

## What we use instead (hybrid, this repo)

```text
Next.js canvas + APIs          ← product UI, Spider graph, auth later
        │
        ▼
Node Factory (AI SDK ToolLoopAgent)   ← build-time only
  tools: study_page, propose_criteria, write_extractor,
         run_extractor_tests, judge_holdout, freeze_node
        │
        ├── local: host agent-browser CLI (offline / companion node)
        └── online: remote-agent-browser (Sandbox image) for inspect + Sandbox for extractor runs

Frozen CompiledTool / Spider node     ← run-time, no LLM
```

| Layer | Choice |
|-------|--------|
| Factory agent loop | **AI SDK `ToolLoopAgent`** + typed `tool()`s |
| Models | AI Gateway model strings (or existing Gemini path) |
| Extractor isolation | **`@vercel/sandbox`** (`EXECUTION_BACKEND=sandbox`) |
| Browser study | **agent-browser** local *or* **remote-agent-browser** in Sandbox (`INSPECT_BACKEND`) |
| Offline CLI | First-class capability — keep as a node/companion path |
| Cursor SDK | Dev/local fallback only (`CODEGEN_BACKEND=cursor\|auto`) |
| Eve | Out of Stage 2 critical path |

---

## Frozen node contract (TS tool definition)

Generated artefacts must stay:

- **Self-contained** — no `require`/`import` of app code
- **Stateless** — `run(input)` only; input is JSON-serialisable page payload
- **Pure** — no `fetch`, no FS, no env (sandbox enforces)
- **Typed by convention** — returns an array of records (collection) or a document payload

See `lib/factory/node-contract.ts`.

---

## Phased delivery (this repo)

| Phase | Work | Status |
|-------|------|--------|
| **A — locked** | This decision doc; runtime facades; Sandbox dep | Done |
| **B — full-in browser** | `remote-agent-browser` for Sandbox Chrome inspect | Done — soak tests still open |
| **C — factory agent** | ToolLoopAgent + tools; replace Cursor-centric `/api/build` | Scaffolded in `lib/factory` — cutover open |
| **D — online MVP** | Vercel link/deploy, Blob/DB for cache, feature-flag host Chrome | Link + deploy done; cache + Sandbox soak open |
| **E — auth / companion** | Sign-in; pair laptop for local-only tools | Open |

Auth stays **E**. Living checklist: [roadmap.md](../roadmap.md).
