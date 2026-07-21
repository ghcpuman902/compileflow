# Roadmap

Living backlog (not the hackathon SMART checklist).

## Done (Phase 0)

- [x] Product repo `ghcpuman902/compileflow` + CompileFlow naming
- [x] Docs tree: vision / pipeline / architecture / ui / infra / archive
- [x] Vercel project linked (`manglekuo-s-team/compileflow`) + production deploy
- [x] Runtime backend switches (`EXECUTION_BACKEND`, `CODEGEN_BACKEND`, `INSPECT_BACKEND`)
- [x] Node Factory scaffold (`lib/factory`) + Sandbox facades
- [x] Canvas persistence → IndexedDB workspaces (`lib/flow/workspace-store.ts`)

## Now (Phase 1 — online MVP)

- [ ] Cut `/api/build` over to Node Factory (`lib/factory`) with streamed tool progress
- [ ] `EXECUTION_BACKEND=sandbox` / `INSPECT_BACKEND=sandbox` soak tests on Vercel
- [ ] Create and set `AGENT_BROWSER_SNAPSHOT_ID` (see [infra/deploy.md](./infra/deploy.md))
- [ ] Move `.cache/` off ephemeral serverless FS (Blob / DB)
- [ ] Feature-flag host Chrome + Cursor on Vercel (they will not work as-is)
- [ ] Choose a LICENSE for the public repo

## Next

- [ ] Holdout judge UX on canvas; show criteria + repair traces
- [ ] HAR / network study tool beside `study_page`
- [ ] Durable cloud workflow store (beyond IndexedDB for multi-device)
- [ ] Point hackathon snapshot README at this repo

## Later

- [ ] Auth (Sign in with Vercel / Clerk) before companion pairing
- [ ] Native companion: local `agent-browser`, ffmpeg, ImageMagick, GPU
- [ ] Media + browser-session node families
- [ ] Scheduling, marketplace, full ClickHouse analytics UI
- [ ] Auto re-compile when page structure drifts

Archived hackathon goals: [archive/hackathon/05-todos-and-goals.md](./archive/hackathon/05-todos-and-goals.md).  
Migration playbook (Phase 0 log): [archive/hackathon/MIGRATION.md](./archive/hackathon/MIGRATION.md).
