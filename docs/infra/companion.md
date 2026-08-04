# Local companion (decision notes)

**Status:** Design only — **do not implement in this stage.** Companion work is Phase 2 / roadmap “Later,” after online MVP paths are solid.

Living checklist: [roadmap.md](../roadmap.md). Earlier sketch: [archive/hackathon/MIGRATION.md](../archive/hackathon/MIGRATION.md) §6.2–6.3.

---

## Problem we want to solve

A **lightweight, local, secure runtime** that the CompileFlow **web UI** can drive for capabilities that should not (or cannot) run on Vercel:

- Deep Chrome / `agent-browser` on the user’s machine  
- Heavy local tools (ffmpeg, ImageMagick, GPU, host FS)  
- Optional “run this harnessed script locally” flows  

Constraints we care about:

| Requirement | Intent |
|-------------|--------|
| **LAN / localhost only** (MVP) | No open internet-facing agent port on the laptop |
| **Key exchange / pairing** | Browser and companion must share a secret before any job runs |
| **Browser-scoped permission** | User grants access from the web origin; revoke ends authority |
| **Additional harness** | Allowlisted binaries, cwd/path jail, timeouts, audit log — never raw shell for cloud-supplied strings |

The **product UI stays the Next.js canvas on Vercel.** The companion is a **sidecar**, not a rewrite of the editor.

---

## Preferred approach (next stage)

Build in this order when we start:

1. **Headless local daemon** (Rust preferred for the security boundary; Bun/Node acceptable for a thin prototype)  
   - Bind `127.0.0.1` / LAN only  
   - Pairing UX via localhost callback or one-time key shown in the web UI  
   - Capability advertisement + job claim for one tool first (e.g. `agent-browser`)  
   - Harness around every spawn  

2. **Optional shell: Tauri** when we need tray, always-on, and nicer approve/deny dialogs  
   - Thin WebView chrome around the same daemon  
   - Do not rebuild the canvas inside Tauri  

Auth on the web app (Sign in with Vercel / Clerk) should land **before** multi-user pairing; local single-machine pairing can use a device key without full product auth for an early spike.

---

## Evaluated and rejected (for this problem)

### Nano (userland-run/nano / NanoVM)

[userland-run/nano](https://github.com/userland-run/nano) — RISC-V Linux userland in WASM; runs BusyBox / Node **inside the browser tab**.

| | |
|--|--|
| Useful for | Pure client-side demos, offline snippet dry-runs, no backend |
| Not useful for | Host Chrome, ffmpeg, real FS, LAN pairing |

**Verdict:** Wrong architecture. In-browser isolation ≠ paired local runtime.

### vercel-labs/native (Native SDK)

[vercel-labs/native](https://github.com/vercel-labs/native) — full native desktop toolkit (Zig engine, `.native` markup, TS compiled to native; no WebView in the binary). Pre-1.0.

| | |
|--|--|
| Useful for | Shipping CompileFlow itself as a native desktop *product* later |
| Not useful for | Sidecar daemon + web control plane (overkill UI stack; wrong risk focus) |

**Verdict:** Impressive, but not the companion bet. Revisit only if we decide the desktop app *is* the product UI.

### Tauri vs Native (summary)

| | **Tauri** | **Native SDK** |
|--|-----------|----------------|
| Role | Thin shell + Rust backend | Full native app framework |
| Fit | Companion tray / approval UI | Standalone CompileFlow desktop |
| Choice | **Yes, if we need a shell** | **No for companion MVP** |

---

## Protocol sketch (unchanged intent; refine at implement time)

See also MIGRATION §6.3. Current lean for MVP:

| Concern | Direction |
|---------|-----------|
| **Transport (MVP)** | Local HTTP/WS on LAN/localhost after pairing — simplest trust model |
| **Transport (later)** | Optional outbound WSS / job queue so cloud can reach companions without inbound ports |
| **Auth** | Paired device key; later bind to signed-in user + machine id |
| **Jobs** | `requiredCapabilities: ["agent-browser", "ffmpeg", …]`; companion claims only what it advertised |
| **Security** | Allowlist tools; path jail; first-use / per-origin approval; never forward cloud secrets into arbitrary local commands; audit both sides |
| **Fallback** | Companion offline → cloud Sandbox / factory path; local-only nodes gated in UI |

---

## Explicit non-goals (now)

- No companion package, daemon, or Tauri scaffold in-repo yet  
- No change to `EXECUTION_BACKEND` / `INSPECT_BACKEND` for companion  
- No Nano or Native SDK dependency for this path  

When Phase 2 starts, implement against this doc and update status here.
