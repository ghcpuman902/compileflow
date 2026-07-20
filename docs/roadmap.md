# Roadmap

Living backlog (not the hackathon SMART checklist).

## Now

- [ ] Cut `/api/build` over to Node Factory (`lib/factory`) with streamed tool progress
- [ ] Vercel link + preview deploy ([infra/deploy.md](./infra/deploy.md))
- [ ] `EXECUTION_BACKEND=sandbox` soak tests; create `AGENT_BROWSER_SNAPSHOT_ID`
- [ ] Move `.cache/` off ephemeral serverless FS (Blob / DB)

## Next

- [ ] Holdout judge UX on canvas; show criteria + repair traces
- [ ] HAR / network study tool beside `study_page`
- [ ] Feature-flag host Chrome + Cursor on Vercel (they will not work as-is)
- [ ] Durable workflow store (replace localStorage-only graphs for multi-device)

## Later

- [ ] Auth (Sign in with Vercel / Clerk) before companion pairing
- [ ] Native companion: local `agent-browser`, ffmpeg, ImageMagick, GPU
- [ ] Media + browser-session node families
- [ ] Scheduling, marketplace, full ClickHouse analytics UI
- [ ] Auto re-compile when page structure drifts

Archived hackathon goals: [archive/hackathon/05-todos-and-goals.md](./archive/hackathon/05-todos-and-goals.md).
