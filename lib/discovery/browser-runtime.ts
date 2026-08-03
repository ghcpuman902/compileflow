/**
 * Run agent-browser locally (host CLI) or via remote-agent-browser (Sandbox).
 *
 * - quickRead always uses the host CLI (HTTP, no Chrome).
 * - deep Chrome sessions use withInspectBrowser(): one AgentBrowser client per
 *   inspect so open → wait → snapshot → eval share page state, then close().
 */
import { execFile } from "node:child_process"
import { promises as fs } from "node:fs"
import path from "node:path"
import { promisify } from "node:util"
import {
  AgentBrowser,
  createBrowserClient,
  type AgentBrowser as AgentBrowserClient,
  type CommandRunner,
} from "remote-agent-browser"
import {
  getInspectBackend,
  sandboxCredentialsConfigured,
} from "@/lib/runtime/backends"
import { withRetry } from "@/lib/workflow/retry"

const execFileAsync = promisify(execFile)

const AB_BIN = path.resolve(
  process.cwd(),
  "node_modules",
  ".bin",
  "agent-browser"
)
const IDLE_TIMEOUT_MS = "180000"
const MAX_BUFFER = 16 * 1024 * 1024
/** Wall-clock for a Sandbox-backed deep inspect session. */
const REMOTE_SESSION_TIMEOUT_MS = 180_000
/** Cap concurrent Sandbox browsers (each = one microVM). */
const DEFAULT_SANDBOX_DEEP_CONCURRENCY = 3

export type InspectBrowser = AgentBrowserClient

function parseJsonLoose(stdout: string): unknown {
  const trimmed = stdout.trim()
  try {
    return JSON.parse(trimmed)
  } catch {
    const firstBrace = trimmed.indexOf("{")
    const firstBracket = trimmed.indexOf("[")
    const candidates = [firstBrace, firstBracket].filter((i) => i >= 0)
    if (candidates.length === 0) {
      throw new Error(
        `agent-browser: no JSON found in output: ${trimmed.slice(0, 200)}`
      )
    }
    const start = Math.min(...candidates)
    return JSON.parse(trimmed.slice(start))
  }
}

/** Host CLI only — used by quickRead on every backend. */
export async function runLocalAgentBrowser(
  args: string[],
  timeoutMs: number
): Promise<unknown> {
  const { stdout } = await execFileAsync(AB_BIN, [...args, "--json"], {
    timeout: timeoutMs,
    maxBuffer: MAX_BUFFER,
    env: { ...process.env, AGENT_BROWSER_IDLE_TIMEOUT_MS: IDLE_TIMEOUT_MS },
  })
  return parseJsonLoose(stdout)
}

/** @deprecated Prefer runLocalAgentBrowser or withInspectBrowser. */
export async function runAgentBrowser(
  args: string[],
  timeoutMs: number
): Promise<unknown> {
  const isCleanup = args.includes("close")
  const run = () => runLocalAgentBrowser(args, timeoutMs)
  if (isCleanup) return run()
  return withRetry(run, { attempts: 2, baseDelayMs: 750 })
}

export const isSandboxInspect = (): boolean => getInspectBackend() === "sandbox"

const sandboxDeepConcurrency = (): number => {
  const raw = Number(process.env.INSPECT_SANDBOX_CONCURRENCY)
  if (Number.isFinite(raw) && raw >= 1) return Math.min(8, Math.floor(raw))
  return DEFAULT_SANDBOX_DEEP_CONCURRENCY
}

class Semaphore {
  private active = 0
  private readonly waiters: Array<() => void> = []

  constructor(private readonly limit: number) {}

  async acquire(): Promise<void> {
    if (this.active >= this.limit) {
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve)
      })
    }
    this.active++
  }

  release(): void {
    this.active--
    const next = this.waiters.shift()
    if (next) next()
  }
}

const sandboxSemaphore = new Semaphore(sandboxDeepConcurrency())

/** Local CommandRunner backing createBrowserClient for INSPECT_BACKEND=local. */
const createLocalCommandRunner = (): CommandRunner => ({
  async run(_cmd, args, opts) {
    try {
      const { stdout, stderr } = await execFileAsync(AB_BIN, args, {
        timeout: opts?.timeoutMs ?? 60_000,
        maxBuffer: MAX_BUFFER,
        env: {
          ...process.env,
          AGENT_BROWSER_IDLE_TIMEOUT_MS: IDLE_TIMEOUT_MS,
          ...opts?.env,
        },
      })
      return { stdout, stderr, exitCode: 0 }
    } catch (error) {
      const err = error as {
        stdout?: string
        stderr?: string
        code?: number | string | null
        killed?: boolean
        message?: string
      }
      return {
        stdout: typeof err.stdout === "string" ? err.stdout : "",
        stderr:
          typeof err.stderr === "string"
            ? err.stderr
            : err.message ?? String(error),
        exitCode: typeof err.code === "number" ? err.code : 1,
      }
    }
  },
  async readFile(filePath) {
    return fs.readFile(filePath)
  },
  async writeFile(filePath, bytes) {
    await fs.writeFile(filePath, bytes)
  },
  async close() {
    /* host process — nothing to tear down */
  },
})

/**
 * One Chrome session for deep inspect / study. Sandbox path uses
 * remote-agent-browser (managed Chromium image); local uses host CLI.
 * Always closes the client in finally. Sandbox sessions are concurrency-capped.
 */
export async function withInspectBrowser<T>(
  session: string,
  fn: (browser: InspectBrowser) => Promise<T>
): Promise<T> {
  const backend = getInspectBackend()

  if (backend === "sandbox") {
    if (!sandboxCredentialsConfigured() && !process.env.VERCEL) {
      throw new Error(
        "INSPECT_BACKEND=sandbox needs VERCEL_OIDC_TOKEN (vercel env pull) " +
          "or VERCEL_TOKEN + TEAM/PROJECT, or deploy with OIDC."
      )
    }
    await sandboxSemaphore.acquire()
    let browser: InspectBrowser | undefined
    try {
      browser = await AgentBrowser.create({
        session,
        timeoutMs: REMOTE_SESSION_TIMEOUT_MS,
      })
      return await fn(browser)
    } finally {
      try {
        await browser?.close()
      } catch {
        /* ignore close failures */
      }
      sandboxSemaphore.release()
    }
  }

  const browser = createBrowserClient(createLocalCommandRunner(), {
    session,
    ownsRunner: false,
  })
  try {
    return await fn(browser)
  } finally {
    try {
      await browser.close()
    } catch {
      /* ignore */
    }
  }
}
