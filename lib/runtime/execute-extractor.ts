/**
 * Unified extractor runner — routes to QuickJS `run`, local Node `vm`,
 * or Vercel Sandbox.
 *
 * Callers (collection build tests, spider run) should use this facade, not
 * a specific backend, so isolation can swap via EXECUTION_BACKEND.
 */
import { runInProcess, type ExtractorInput, type RunResult } from "@/lib/build/execute"
import { getExecutionBackend, sandboxCredentialsConfigured } from "./backends"
import { runInQuickJs } from "./execute-run"
import { EXTRACTOR_TIMEOUT_MS } from "./limits"

export type { ExtractorInput, RunResult }

async function runInVercelSandbox(
  source: string,
  input: unknown,
  timeoutMs: number
): Promise<RunResult> {
  if (!sandboxCredentialsConfigured()) {
    return {
      output: undefined,
      logs: [],
      error:
        "EXECUTION_BACKEND=sandbox but Sandbox credentials are missing. " +
        "Set VERCEL_TOKEN, VERCEL_TEAM_ID, VERCEL_PROJECT_ID (local) or deploy with OIDC.",
    }
  }

  // Dynamic import so local-only installs without calling Sandbox still typecheck
  // once the package is present; keep the require path soft until wired.
  try {
    const { Sandbox } = await import("@vercel/sandbox")
    const credentials =
      process.env.VERCEL_TOKEN &&
      process.env.VERCEL_TEAM_ID &&
      process.env.VERCEL_PROJECT_ID
        ? {
            token: process.env.VERCEL_TOKEN,
            teamId: process.env.VERCEL_TEAM_ID,
            projectId: process.env.VERCEL_PROJECT_ID,
          }
        : {}

    const sandbox = await Sandbox.create({
      ...credentials,
      runtime: "node24",
      timeout: Math.max(timeoutMs + 15_000, 30_000),
    })

    try {
      const harness = buildSandboxHarness(source)
      await sandbox.writeFiles([
        { path: "extractor.mjs", content: harness },
        { path: "input.json", content: JSON.stringify(input ?? null) },
      ])

      const cmd = await sandbox.runCommand({
        cmd: "node",
        args: ["extractor.mjs"],
      })
      const stdout = await cmd.stdout()
      const stderr = await cmd.stderr()
      const exitCode = cmd.exitCode

      if (exitCode !== 0) {
        return {
          output: undefined,
          logs: stderr ? [stderr] : [],
          error: stderr.trim() || `Sandbox extractor exited with code ${exitCode}`,
        }
      }

      return parseSandboxStdout(stdout)
    } finally {
      await sandbox.stop()
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (message.includes("Cannot find module") || message.includes("@vercel/sandbox")) {
      return {
        output: undefined,
        logs: [],
        error:
          "EXECUTION_BACKEND=sandbox requires `@vercel/sandbox`. Run: pnpm add @vercel/sandbox",
      }
    }
    return {
      output: undefined,
      logs: [],
      error: message,
    }
  }
}

/**
 * Wrap generated `run(input)` so the sandbox process prints a single JSON
 * envelope: `{ ok, output?, error?, logs[] }`.
 */
function buildSandboxHarness(source: string): string {
  return `import { readFileSync } from "node:fs";
const logs = [];
const console = {
  log: (...a) => logs.push(a.map(String).join(" ")),
  info: (...a) => logs.push(a.map(String).join(" ")),
  warn: (...a) => logs.push(a.map(String).join(" ")),
  error: (...a) => logs.push(a.map(String).join(" ")),
  debug: (...a) => logs.push(a.map(String).join(" ")),
};
const module = { exports: {} };
const exports = module.exports;
${source}
const __input = JSON.parse(readFileSync("input.json", "utf8"));
let fn;
if (typeof run === "function") fn = run;
else if (typeof module.exports === "function") fn = module.exports;
else if (module.exports && typeof module.exports.run === "function") fn = module.exports.run;
else if (module.exports && typeof module.exports.default === "function") fn = module.exports.default;
if (typeof fn !== "function") {
  process.stdout.write(JSON.stringify({ ok: false, error: "Generated artefact does not define a callable run(input)", logs }));
  process.exit(1);
}
try {
  const output = fn(__input);
  process.stdout.write(JSON.stringify({ ok: true, output, logs }));
} catch (err) {
  process.stdout.write(JSON.stringify({
    ok: false,
    error: err instanceof Error ? err.message : String(err),
    logs,
  }));
  process.exit(1);
}
`
}

function parseSandboxStdout(stdout: string): RunResult {
  const trimmed = stdout.trim()
  try {
    const parsed = JSON.parse(trimmed) as {
      ok?: boolean
      output?: unknown
      error?: string
      logs?: string[]
    }
    if (parsed.ok) {
      return { output: parsed.output, logs: parsed.logs ?? [] }
    }
    return {
      output: undefined,
      logs: parsed.logs ?? [],
      error: parsed.error ?? "Sandbox extractor failed",
    }
  } catch {
    return {
      output: undefined,
      logs: [],
      error: `Sandbox returned non-JSON stdout: ${trimmed.slice(0, 200)}`,
    }
  }
}

/** Run a generated extractor with the configured execution backend. */
export async function runExtractor(
  source: string,
  input: unknown,
  timeoutMs = EXTRACTOR_TIMEOUT_MS,
  abortSignal?: AbortSignal
): Promise<RunResult> {
  const backend = getExecutionBackend()
  if (backend === "sandbox") {
    return runInVercelSandbox(source, input, timeoutMs)
  }
  if (backend === "local") {
    return runInProcess(source, input, timeoutMs, abortSignal)
  }
  return runInQuickJs(source, input, timeoutMs, abortSignal)
}
