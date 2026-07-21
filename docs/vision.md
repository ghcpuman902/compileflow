# CompileFlow — vision

**Product name:** CompileFlow  
**Heritage:** tokens& Multiagents Hackathon winner (London, June 2026) as “Agentic Workflow Compiler”

## One line

An agent that turns live URLs into tested, sandboxed, reusable TypeScript nodes — then steps aside so runs stay deterministic.

## What it is / is not

| Is | Is not |
|----|--------|
| A **factory of nodes** (study → criteria → write → test → freeze) | An agent that reasons on every production run |
| Agentic at **build** time | Another chat-agent runtime that *is* the automation |
| Deterministic Spider / extractor at **run** time | Unbounded multi-agent theatre |

**Thesis:** Agentic at build time, deterministic at run time, agentic again only when pages break.

## Problem

Online agent platforms keep an LLM in the loop for stable extract/transform jobs. Local automation is powerful but lacks a visual, inspectable graph. CompileFlow bridges them: agents design typed nodes; frozen code re-runs without model cost.

## Product surface

Blender-inspired node canvas (React Flow). Nodes = generated TS, trusted adapters, browser tools, (later) media/local GPU, human approval.

## Where to read next

| Doc | Role |
|-----|------|
| [pipeline.md](./pipeline.md) | Canonical Discover → Build → Freeze → Run |
| [infra/node-factory.md](./infra/node-factory.md) | Stage 2 factory agent + Sandbox (not Eve) |
| [infra/deploy.md](./infra/deploy.md) | Vercel (linked) — env & deploy |
| [roadmap.md](./roadmap.md) | Living backlog — Phase 0 done |
| [archive/hackathon/](./archive/hackathon/) | Frozen hackathon notes + migration log |
