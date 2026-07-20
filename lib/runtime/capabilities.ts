/**
 * Capability advertisement — what this runtime can do right now.
 */
import {
  getCodegenBackend,
  getExecutionBackend,
  getInspectBackend,
  sandboxCredentialsConfigured,
} from "./backends"

export type CapabilityId =
  | "extractor.local-vm"
  | "extractor.vercel-sandbox"
  | "codegen.cursor"
  | "codegen.gemini"
  | "codegen.factory"
  | "inspect.agent-browser.local"
  | "inspect.agent-browser.sandbox"
  | "inspect.quick-read"
  | "docs.tavily"

export type Capability = {
  id: CapabilityId
  available: boolean
  locus: "process" | "host-cli" | "vercel-sandbox" | "factory-agent" | "external-api"
  note?: string
}

export const listCapabilities = (): Capability[] => {
  const execution = getExecutionBackend()
  const codegen = getCodegenBackend()
  const inspect = getInspectBackend()
  const sandboxOk = sandboxCredentialsConfigured()
  const hasCursor = Boolean(process.env.CURSOR_API_KEY)
  const hasGemini = Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY)
  const hasTavily = Boolean(process.env.TAVILY_API_KEY)
  const hasGateway = Boolean(
    process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL
  )

  return [
    {
      id: "extractor.local-vm",
      available: execution === "local",
      locus: "process",
      note: "Prototype isolation only — not for untrusted multi-tenant prod.",
    },
    {
      id: "extractor.vercel-sandbox",
      available: execution === "sandbox" && sandboxOk,
      locus: "vercel-sandbox",
      note: sandboxOk
        ? undefined
        : "Set VERCEL_TOKEN + TEAM/PROJECT or deploy with OIDC.",
    },
    {
      id: "codegen.cursor",
      available: (codegen === "auto" || codegen === "cursor") && hasCursor,
      locus: "host-cli",
      note: "Local Cursor Agent SDK fallback.",
    },
    {
      id: "codegen.gemini",
      available: (codegen === "auto" || codegen === "gemini") && hasGemini,
      locus: "external-api",
    },
    {
      id: "codegen.factory",
      available: codegen === "factory" && (hasGateway || hasGemini),
      locus: "factory-agent",
      note: "AI SDK ToolLoopAgent Node Factory — target Stage 2 path.",
    },
    {
      id: "inspect.agent-browser.local",
      available: inspect === "local",
      locus: "host-cli",
      note: "Offline CLI node — companion / laptop deep inspect.",
    },
    {
      id: "inspect.agent-browser.sandbox",
      available: inspect === "sandbox" && sandboxOk,
      locus: "vercel-sandbox",
      note: process.env.AGENT_BROWSER_SNAPSHOT_ID
        ? "Using AGENT_BROWSER_SNAPSHOT_ID"
        : "Works without snapshot but cold-installs Chrome (~minutes).",
    },
    {
      id: "inspect.quick-read",
      available: true,
      locus: inspect === "sandbox" ? "vercel-sandbox" : "host-cli",
    },
    {
      id: "docs.tavily",
      available: hasTavily,
      locus: "external-api",
    },
  ]
}

export const requireCapability = (id: CapabilityId): void => {
  const cap = listCapabilities().find((c) => c.id === id)
  if (!cap?.available) {
    throw new Error(
      `Capability "${id}" is not available. ${cap?.note ?? "Check runtime backends / env."}`
    )
  }
}
