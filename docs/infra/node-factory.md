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
| One sandbox as the agent’s bash home | `run` (QuickJS) for untrusted extractors + Sandbox Chrome for inspect; UI stays Next.js |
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
        └── online: run (QuickJS) for extractors; Vercel Sandbox (+ Chrome snapshot) for inspect

Frozen CompiledTool / Spider node     ← run-time, no LLM
```

| Layer | Choice |
|-------|--------|
| Factory agent loop | **AI SDK `ToolLoopAgent`** + typed `tool()`s |
| Models | AI Gateway model strings (or existing Gemini path) |
| Extractor isolation | **Vercel `run`** (QuickJS, `EXECUTION_BACKEND=run`). Escape hatches: `local` / `sandbox` |
| Browser study | **agent-browser** local *or* in Sandbox (`INSPECT_BACKEND`) |
| Offline CLI | First-class capability — keep as a node/companion path |
| Cursor SDK | Dev/local fallback only (`CODEGEN_BACKEND=cursor\|auto`) |
| Eve | Out of Stage 2 critical path |

---

## Frozen node contract (TS tool definition)

Generated artefacts must stay:

- **Self-contained** — no `require`/`import` of app code
- **Stateless** — `run(input)` only; input is JSON-serialisable page payload
- **Pure** — no `fetch`, no FS, no env (`run` / sandbox enforce)
- **Typed by convention** — returns an array of records (collection) or a document payload

See `lib/factory/node-contract.ts`.

---

## Notes: graph-engineering read-through (Jul 2026)

Source: ["Graph Engineering with Claude"](https://x.com/0xcodez/status/2079165300625330317) (@0xCodez) — turning linear agent scripts into parallel node/edge graphs: fan-out/fan-in, verifiers on edges, convergent cycles, model tiering. Checked against this repo's actual code, not just the metaphor:

- **Stage 1 already does this right.** `discoverUrls` (`lib/discovery/discover.ts`) is a textbook fan-out/fan-in: `Promise.allSettled` over every pasted URL, one `inspectUrl` per URL, a bad URL doesn't sink the batch, and `aggregate()` is the fan-in/reduce step in plain code — no agent spent combining results. Matches "isolate nodes so one failure can't poison the graph" and "treat the edge as a data contract."

- **Stage 2 (Node Factory) is still a linear chain, not a graph.** `createNodeFactoryAgent` (`lib/factory/agent.ts`) is one `ToolLoopAgent` walking `study_page` → `write_extractor` → `run_extractor_tests` → `judge_holdout` sequentially — even when the work is independent. Studying N golden URLs, or testing against N holdout URLs, happens one tool call at a time inside a single agent loop instead of fanning out. Candidate: parallelize `study_page` across the golden set (and the holdout runs in `judge_holdout`) the same way `discoverUrls` already fans out Stage 1 — turns per-page latency from N × page-time into roughly one page-time.

- **`judge_holdout` is a single pass, not a verifier.** It runs the extractor once per holdout URL and hands raw criteria to the same model call to decide "does this still match" — no adversarial or perspective-diverse check. This is exactly the open roadmap item "Holdout judge UX on canvas; show criteria + repair traces" — the graph pattern gives it a concrete shape: judge each holdout page from a couple of distinct lenses (record-count drift, required-field coverage, sample spot-check) and only accept when they agree, rather than one model call deciding alone.

- **The repair loop has no explicit convergence rule.** `write_extractor` → `run_extractor_tests` → repair is bounded by a flat retry count today (2 attempts, per the Phase 1 polish log in `roadmap.md`), not by "stop once repairs stop surfacing new failures." A loop-until-dry rule — dedupe failing criteria against everything seen across attempts, stop after K rounds with nothing new — would be a cheaper, more principled stopping condition than a fixed cap.

- **Model tiering is unused.** The whole tool loop runs on one `DEFAULT_FACTORY_MODEL`, including cheap/repetitive decisions (`list_urls`, deciding to call `study_page`) and the steps that actually need judgment (`write_extractor`, `judge_holdout`). Once study/judge steps are fanned out into real parallel calls, they're natural candidates for a cheaper model, keeping spend on the extractor-authoring and holdout-adjudication steps.

- **The node/edge vocabulary is already literal here, not just a metaphor.** `lib/engine/graph/ir.ts` (`WorkflowNode`/`WorkflowEdge`/`WorkflowGraph`) and `lib/factory/node-contract.ts` already give runtime Spider nodes bounded, schema-typed inputs/outputs — the "give every node a contract" principle the article argues for. Worth a later look at whether the *build-time* factory orchestration (study → plan → write → test → judge) should be its own small graph/IR instead of an implicit `ToolLoopAgent` script, so build-time and run-time share one mental model.

Not obviously relevant to us today: the "dynamic workflows" self-routing feature and the diff-size router example — we don't have Claude-authored orchestration scripts or a diff-review use case for those to attach to.

---

## Phased delivery (this repo)

| Phase | Work | Status |
|-------|------|--------|
| **A — locked** | This decision doc; runtime facades; Sandbox dep | Done |
| **B — full-in browser** | agent-browser inside Sandbox + snapshot script (`pnpm sandbox:snapshot`) | Scaffolded — soak + snapshot id still open |
| **C — factory agent** | ToolLoopAgent + tools; replace Cursor-centric `/api/build` | Scaffolded in `lib/factory` — cutover open |
| **D — online MVP** | Vercel link/deploy, Blob/DB for cache, feature-flag host Chrome | Link + deploy done; cache + Sandbox soak open |
| **E — auth / companion** | Sign-in; pair laptop for local-only tools | Open — decisions in [companion.md](./companion.md); **do not implement until that stage** |

Auth stays **E**. Living checklist: [roadmap.md](../roadmap.md).
