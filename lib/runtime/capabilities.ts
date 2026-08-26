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
  | "extractor.run-sdk"
  | "extractor.local-vm"
  | "extractor.vercel-sandbox"
  | "codegen.cursor"
  | "codegen.gateway"
  | "codegen.factory"
  | "inspect.agent-browser.local"
  | "inspect.agent-browser.sandbox"
  | "inspect.quick-read"

export type Capability = {
  id: CapabilityId
  available: boolean
  locus: "process" | "host-cli" | "vercel-sandbox" | "factory-agent" | "external-api" | "run-sdk"
  note?: string
}

export const listCapabilities = (): Capability[] => {
  const execution = getExecutionBackend()
  const codegen = getCodegenBackend()
  const inspect = getInspectBackend()
  const sandboxOk = sandboxCredentialsConfigured()
  const hasCursor = Boolean(process.env.CURSOR_API_KEY)
  const hasGateway = Boolean(
    process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL
  )

  return [
    {
      id: "extractor.run-sdk",
      available: execution === "run",
      locus: "run-sdk",
      note: "Hardened QuickJS via Vercel `run`. Default extractor backend.",
    },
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
      id: "codegen.gateway",
      available: hasGateway,
      locus: "external-api",
      note: "Vercel AI Gateway (OIDC on Vercel, or AI_GATEWAY_API_KEY locally).",
    },
    {
      id: "codegen.factory",
      available: codegen === "factory" && hasGateway,
      locus: "factory-agent",
      note: "AI SDK ToolLoopAgent Node Factory.",
    },
    {
      id: "inspect.agent-browser.local",
      available: inspect === "local",
      locus: "host-cli",
      note: "Host agent-browser CLI.",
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
