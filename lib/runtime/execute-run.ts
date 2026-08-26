/**
 * Execute a generated extractor in Vercel `run` (hardened QuickJS).
 *
 * Page HTML is passed through a host function so it does not count against
 * `maxSourceBytes`. Guest `console.*` is buffered in-sandbox and flushed once
 * so extractors can keep using synchronous `console.log`.
 */
import { createRunner, RunError, type HostFunctions } from "run"
import type { RunResult } from "@/lib/build/execute"
import { EXTRACTOR_TIMEOUT_MS } from "./limits"

const MIB = 1024 * 1024

const EXTRACTOR_LIMITS = {
  memoryLimitBytes: 64 * MIB,
  maxHostFunctionOutputBytes: 16 * MIB,
  maxResultBytes: 8 * MIB,
  maxSourceBytes: 256 * 1024,
} as const

const extractorRunner = createRunner({
  limits: EXTRACTOR_LIMITS,
})

/**
 * Wrap generated `run(input)` so QuickJS resolves the artefact, loads input
 * via `page.get()`, and returns the result from a function-body program.
 */
export const wrapExtractorForRun = (source: string): string => {
  return `
const module = { exports: {} };
const exports = module.exports;
const __capturedLogs = [];
const stringifyGuest = (arg) => {
  if (typeof arg === "string") return arg;
  try { return JSON.stringify(arg); } catch { return String(arg); }
};
const console = {
  log: (...a) => { __capturedLogs.push(a.map(stringifyGuest).join(" ")); },
  info: (...a) => { __capturedLogs.push(a.map(stringifyGuest).join(" ")); },
  warn: (...a) => { __capturedLogs.push(a.map(stringifyGuest).join(" ")); },
  error: (...a) => { __capturedLogs.push(a.map(stringifyGuest).join(" ")); },
  debug: (...a) => { __capturedLogs.push(a.map(stringifyGuest).join(" ")); },
};
${source}
let fn;
if (typeof run === "function") fn = run;
else if (typeof module.exports === "function") fn = module.exports;
else if (module.exports && typeof module.exports.run === "function") fn = module.exports.run;
else if (module.exports && typeof module.exports.default === "function") fn = module.exports.default;
if (typeof fn !== "function") {
  throw new Error("Generated artefact does not define a callable run(input)");
}
const input = await page.get();
const output = fn(input);
const resolved = (output && typeof output.then === "function") ? await output : output;
await logs.flush(__capturedLogs);
return resolved;
`
}

const hostFunctionsFor = (input: unknown, capturedLogs: string[]): HostFunctions => ({
  page: {
    get: () => input,
  },
  logs: {
    flush: (lines: unknown) => {
      if (!Array.isArray(lines)) return
      for (const line of lines) {
        capturedLogs.push(typeof line === "string" ? line : String(line))
      }
    },
  },
})

/** Run a generated extractor in a fresh QuickJS worker. */
export const runInQuickJs = async (
  source: string,
  input: unknown,
  timeoutMs = EXTRACTOR_TIMEOUT_MS,
  abortSignal?: AbortSignal
): Promise<RunResult> => {
  const logs: string[] = []

  try {
    const result = await extractorRunner.run({
      source: wrapExtractorForRun(source),
      hostFunctions: hostFunctionsFor(input, logs),
      limits: { timeoutMs },
      abortSignal,
    })

    if (result.status === "interrupted") {
      return {
        output: undefined,
        logs,
        error: "Extractor interrupted unexpectedly",
        errorCode: "RUN_INTERRUPTED",
      }
    }

    return { output: result.value, logs }
  } catch (err) {
    const { message, code } = formatRunError(err)
    return {
      output: undefined,
      logs,
      error: message,
      errorCode: code,
    }
  }
}

const formatRunError = (err: unknown): { message: string; code?: string } => {
  if (RunError.isInstance(err)) {
    return { message: err.message, code: err.code }
  }
  return {
    message: err instanceof Error ? err.message : String(err),
  }
}
