/**
 * Run agent-browser locally (host CLI) or inside Vercel Sandbox.
 */
import { execFile } from "node:child_process"
import path from "node:path"
import { promisify } from "node:util"
import type { Sandbox } from "@vercel/sandbox"
import { getInspectBackend } from "@/lib/runtime/backends"
import { withBrowserSandbox } from "@/lib/factory/browser"
import { withRetry } from "@/lib/workflow/retry"

const execFileAsync = promisify(execFile)

const AB_BIN = path.resolve(process.cwd(), "node_modules", ".bin", "agent-browser")
const IDLE_TIMEOUT_MS = "180000"
const MAX_BUFFER = 16 * 1024 * 1024

function parseJsonLoose(stdout: string): unknown {
  const trimmed = stdout.trim()
  try {
    return JSON.parse(trimmed)
  } catch {
    const firstBrace = trimmed.indexOf("{")
    const firstBracket = trimmed.indexOf("[")
    const candidates = [firstBrace, firstBracket].filter((i) => i >= 0)
    if (candidates.length === 0) {
      throw new Error(`agent-browser: no JSON found in output: ${trimmed.slice(0, 200)}`)
    }
    const start = Math.min(...candidates)
    return JSON.parse(trimmed.slice(start))
  }
}

async function runAbLocal(args: string[], timeoutMs: number): Promise<unknown> {
  const { stdout } = await execFileAsync(AB_BIN, [...args, "--json"], {
    timeout: timeoutMs,
    maxBuffer: MAX_BUFFER,
    env: { ...process.env, AGENT_BROWSER_IDLE_TIMEOUT_MS: IDLE_TIMEOUT_MS },
  })
  return parseJsonLoose(stdout)
}

async function runAbInSandbox(
  sandbox: Sandbox,
  args: string[]
): Promise<unknown> {
  const result = await sandbox.runCommand("agent-browser", [...args, "--json"])
  const stdout = (await result.stdout()).trim()
  const stderr = (await result.stderr()).trim()
  if (result.exitCode !== 0) {
    throw new Error(stderr || stdout || `agent-browser exited ${result.exitCode}`)
  }
  return parseJsonLoose(stdout)
}

/** Best-effort cleanup commands should not be retried on failure. */
const isCleanupCommand = (args: string[]): boolean => args.includes("close")

/** Execute agent-browser with automatic local vs Sandbox routing. */
export async function runAgentBrowser(
  args: string[],
  timeoutMs: number
): Promise<unknown> {
  const backend = getInspectBackend()
  const run =
    backend === "sandbox"
      ? () => withBrowserSandbox((sandbox) => runAbInSandbox(sandbox, args))
      : () => runAbLocal(args, timeoutMs)

  if (isCleanupCommand(args)) return run()
  return withRetry(run, { attempts: 2, baseDelayMs: 750 })
}

export const isSandboxInspect = (): boolean => getInspectBackend() === "sandbox"
