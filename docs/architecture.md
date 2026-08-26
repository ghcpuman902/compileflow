# Architecture (current)

Canonical user/pipeline behaviour: [pipeline.md](./pipeline.md).  
Online Stage 2 + isolation: [infra/node-factory.md](./infra/node-factory.md).

## Layers

```text
Browser canvas (React Flow)
  → Next.js API routes
      → Discover / study (agent-browser: local CLI or Sandbox Chrome)
      → Node Factory (AI SDK ToolLoopAgent)  [target; legacy Cursor/Gemini still in /api/build]
      → runExtractor (QuickJS `run` default | Node vm | Vercel Sandbox)
      → Freeze CompiledTool → Spider run (no LLM)
```

| Concern | Offline default | Online target |
|---------|-----------------|---------------|
| Inspect | Host `agent-browser` | `remote-agent-browser` (managed Chromium Sandbox image) |
| Codegen | Cursor SDK → Gemini | Node Factory (`lib/factory`) |
| Extractor isolation | Vercel `run` (QuickJS) | Same (`local` / `sandbox` escape hatches) |
| Cache | `.cache/` filesystem | Blob/DB (not done yet) |
| Auth | None | Later |

Env switches: `EXECUTION_BACKEND`, `CODEGEN_BACKEND`, `INSPECT_BACKEND` — see `.env.example`.

## Artefacts

- **DiscoveryResult** / page inspections — Stage 1 shapes  
- **CompiledTool** — frozen `run(input)` source + schema metadata  
- **BuildArtifact** — preview, records, repair counts  
- Canvas graph — XYFlow nodes/edges in **IndexedDB** (`compileflow` DB via `lib/flow/workspace-store.ts`); active workspace id in `localStorage` (`compileflow:activeWorkspaceId`)

Types live in `lib/workflow/content-types.ts`. Prefer a separate compile IR from canvas shape over time.

## Capabilities

`GET /api/runtime` and `listCapabilities()` advertise what this process can do (local CLI vs Sandbox vs factory). Deep Chrome inspect stays a first-class **offline / companion** capability.

Local companion (paired daemon / optional Tauri shell) is **design-only** for now — decisions and rejected options: [infra/companion.md](./infra/companion.md).

Hackathon-era role diagrams and IR sketches: [archive/hackathon/02-architecture-and-models.md](./archive/hackathon/02-architecture-and-models.md).
