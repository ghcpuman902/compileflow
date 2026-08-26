/**
 * Runtime backend selection for CompileFlow.
 *
 * Extractors default to Vercel `run` (QuickJS) locally and on Vercel.
 * Inspect still defaults to host CLI locally and Sandbox on Vercel.
 */

export type ExecutionBackend = "run" | "local" | "sandbox"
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

const onVercel = (): boolean =>
  Boolean(process.env.VERCEL || process.env.VERCEL_ENV)

/** Where generated extractors run (build tests + spider run). */
export const getExecutionBackend = (): ExecutionBackend => {
  const explicit = process.env.EXECUTION_BACKEND?.trim().toLowerCase()
  if (explicit === "run" || explicit === "local" || explicit === "sandbox") {
    return explicit
  }
  return "run"
}

export const getCodegenBackend = (): CodegenBackend =>
  parseEnum(
    process.env.CODEGEN_BACKEND,
    ["auto", "cursor", "gemini", "factory"] as const,
    "auto"
  )

/** Page inspect / agent-browser — Sandbox on Vercel by default. */
export const getInspectBackend = (): InspectBackend => {
  const explicit = process.env.INSPECT_BACKEND?.trim().toLowerCase()
  if (explicit === "sandbox") {
    if (sandboxCredentialsConfigured() || onVercel()) return "sandbox"
    // Leftover .env.local flags must not brick local Discover when OIDC
    // / Sandbox tokens are missing — fall back to the host CLI.
    return "local"
  }
  if (explicit === "local") return "local"
  return onVercel() ? "sandbox" : "local"
}

export const sandboxCredentialsConfigured = (): boolean =>
  Boolean(
    process.env.VERCEL_OIDC_TOKEN ||
      process.env.VERCEL ||
      (process.env.VERCEL_TOKEN &&
        process.env.VERCEL_TEAM_ID &&
        process.env.VERCEL_PROJECT_ID)
  )
