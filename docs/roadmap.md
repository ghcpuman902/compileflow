# Roadmap

Living backlog (not the hackathon SMART checklist).

## Done (Phase 0)

- [x] Product repo `ghcpuman902/compileflow` + CompileFlow naming
- [x] Docs tree: vision / pipeline / architecture / ui / infra / archive
- [x] Vercel project linked (`manglekuo-s-team/compileflow`) + production deploy
- [x] Runtime backend switches (`EXECUTION_BACKEND`, `CODEGEN_BACKEND`, `INSPECT_BACKEND`)
- [x] Node Factory scaffold (`lib/factory`) + Sandbox facades
- [x] Canvas persistence → IndexedDB workspaces (`lib/flow/workspace-store.ts`)

## Done (Phase 1 polish — finished-product push)

Core pipeline robustness and editor ergonomics beyond MVP:

- [x] NDJSON progress streaming from `/api/discover` and `/api/build` into the live activity log
- [x] Working Stop / cancel via `AbortController` + cooperative server-side cancellation; `maxDuration` on long routes
- [x] Per-URL spider run failure aggregation surfaced in the spider node UI
- [x] Bounded retries (2 attempts, backoff) for agent-browser inspection and LLM gateway calls
- [x] `app/error.tsx` route error boundary + IndexedDB-unavailable empty state
- [x] Canvas undo/redo (`⌘Z` / `⌘⇧Z`) for structural changes
- [x] Copy / paste / duplicate nodes (`⌘C` / `⌘V` / `⌘D`) and duplicate-workspace action
- [x] Export / import self-contained workspace JSON (embeds frozen spider tool source)
- [x] Editable workspace title + autosave indicator in the toolbar
- [x] Node palette always accessible in the sidebar
- [x] Keyboard shortcut help (`?`) and theme toggle (system / light / dark)
- [x] Dead legacy canvas components and unused `/api/workflow/execute` removed
- [x] Vitest coverage for history, clipboard, export/import, retry, and spider failure aggregation

## Now (Phase 1 — remaining online MVP)

- [ ] Cut `/api/build` over to Node Factory (`lib/factory`) with streamed tool progress
- [x] Default extractor isolation to Vercel `run` (QuickJS); keep `local` / `sandbox` as escape hatches
- [x] Deep Chrome inspect via `remote-agent-browser` (replaces DIY `AGENT_BROWSER_SNAPSHOT_ID`)
- [ ] `INSPECT_BACKEND=sandbox` soak tests on Vercel
- [ ] Move `.cache/` off ephemeral serverless FS (Blob / DB)
- [ ] Feature-flag host Chrome + Cursor on Vercel (they will not work as-is)
- [ ] Choose a LICENSE for the public repo

## Next

- [ ] Holdout judge UX on canvas; show criteria + repair traces — see graph-engineering notes in [infra/node-factory.md](./infra/node-factory.md) for a fan-out + multi-lens verifier shape for this
- [ ] Fan out `study_page` (golden set) and holdout runs in the factory agent instead of walking them one tool call at a time — same pattern `discoverUrls` already uses for Stage 1 ([infra/node-factory.md](./infra/node-factory.md))
- [ ] HAR / network study tool beside `study_page`
- [ ] Durable cloud workflow store (beyond IndexedDB for multi-device)
- [ ] Point hackathon snapshot README at this repo

## Later

- [ ] Auth (Sign in with Vercel / Clerk) before companion pairing
- [ ] Local companion MVP — see [infra/companion.md](./infra/companion.md) (design only until that stage)
  - Daemon first (LAN/localhost + key pairing + harness); Tauri shell optional for tray/approvals
  - One local capability first (e.g. `agent-browser`), then ffmpeg / ImageMagick / GPU
  - **Not** Nano (in-browser WASM) or vercel-labs/native for the sidecar
- [ ] Media + browser-session node families
- [ ] Scheduling, marketplace, full ClickHouse analytics UI
- [ ] Auto re-compile when page structure drifts

Archived hackathon goals: [archive/hackathon/05-todos-and-goals.md](./archive/hackathon/05-todos-and-goals.md).  
Migration playbook (Phase 0 log): [archive/hackathon/MIGRATION.md](./archive/hackathon/MIGRATION.md).
