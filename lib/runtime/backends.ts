/**
 * Runtime backend selection for CompileFlow.
 *
 * Offline (local) remains the default so laptop demos keep working. Online
 * paths (Vercel Sandbox + Node Factory agent) are selected via env.
 *
 * See docs/infra/node-factory.md — Eve is NOT the Stage 2 runtime.
 */

export type ExecutionBackend = "local" | "sandbox"
export type CodegenBackend = "auto" | "cursor" | "gemini" | "factory"
export type InspectBackend = "local" | "sandbox"

const parseEnum = <T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  fallback: T
): T => {
  if (!value) return fallback
  const normalized = value.trim().toLowerCase() as T
  return allowed.includes(normalized) ? normalized : fallback
}

/** Where generated extractors run (build tests + spider run). */
export const getExecutionBackend = (): ExecutionBackend =>
  parseEnum(process.env.EXECUTION_BACKEND, ["local", "sandbox"] as const, "local")

/**
 * Stage 2 codegen / factory agent.
 * - auto: Cursor SDK when CURSOR_API_KEY is set, else Gemini
 * - factory: AI SDK ToolLoopAgent Node Factory (target online path)
 */
export const getCodegenBackend = (): CodegenBackend =>
  parseEnum(
    process.env.CODEGEN_BACKEND,
    ["auto", "cursor", "gemini", "factory"] as const,
    "auto"
  )

/**
 * Page inspect / agent-browser.
 * - local: host CLI (offline companion path)
 * - sandbox: agent-browser inside a Vercel Sandbox snapshot (online)
 */
export const getInspectBackend = (): InspectBackend =>
  parseEnum(process.env.INSPECT_BACKEND, ["local", "sandbox"] as const, "local")

export const sandboxCredentialsConfigured = (): boolean =>
  Boolean(
    process.env.VERCEL_OIDC_TOKEN ||
      process.env.VERCEL ||
      (process.env.VERCEL_TOKEN &&
        process.env.VERCEL_TEAM_ID &&
        process.env.VERCEL_PROJECT_ID)
  )
