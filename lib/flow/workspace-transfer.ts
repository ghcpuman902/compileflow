/**
 * Self-contained workspace export/import format.
 *
 * The export embeds the frozen extractor tools referenced by spider nodes so
 * a graph file can be re-imported on another machine and its spiders can run
 * without rebuilding (the tools are restored to the server cache on import).
 */
import type { Edge, Node, Viewport } from "@xyflow/react"

import type {
  DiscoverFactoryData,
  SpiderNodeData,
} from "@/lib/flow/canvas-types"
import type { CompiledTool } from "@/lib/workflow/content-types"

export const WORKSPACE_EXPORT_KIND = "compileflow-workspace"
export const WORKSPACE_EXPORT_VERSION = 1

export type WorkspaceExportFile = {
  kind: typeof WORKSPACE_EXPORT_KIND
  version: number
  exportedAt: string
  title: string
  nodes: Node[]
  edges: Edge[]
  viewport?: Viewport
  /** Frozen extractors referenced by spider nodes, keyed by runId. */
  tools: Record<string, CompiledTool>
}

/** All runIds referenced by spider nodes or factory-embedded spiders. */
export const collectSpiderRunIds = (nodes: Node[]): string[] => {
  const ids = new Set<string>()
  for (const node of nodes) {
    if (node.type === "spider") {
      const runId = (node.data as SpiderNodeData).runId
      if (runId) ids.add(runId)
    }
    if (node.type === "discover-factory") {
      const embedded = (node.data as DiscoverFactoryData).embeddedSpider
      if (embedded?.runId) ids.add(embedded.runId)
    }
  }
  return [...ids]
}

export const serializeWorkspaceExport = (
  workspace: {
    title: string
    nodes: Node[]
    edges: Edge[]
    viewport?: Viewport
  },
  tools: Record<string, CompiledTool>,
): WorkspaceExportFile => ({
  kind: WORKSPACE_EXPORT_KIND,
  version: WORKSPACE_EXPORT_VERSION,
  exportedAt: new Date().toISOString(),
  title: workspace.title,
  nodes: workspace.nodes,
  edges: workspace.edges,
  viewport: workspace.viewport,
  tools,
})

export type ParseWorkspaceExportResult =
  | { ok: true; file: WorkspaceExportFile }
  | { ok: false; error: string }

export const parseWorkspaceExport = (
  raw: string,
): ParseWorkspaceExportResult => {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, error: "File is not valid JSON" }
  }

  if (typeof parsed !== "object" || parsed === null) {
    return { ok: false, error: "File is not a workspace export" }
  }

  const candidate = parsed as Partial<WorkspaceExportFile>
  if (candidate.kind !== WORKSPACE_EXPORT_KIND) {
    return { ok: false, error: "File is not a CompileFlow workspace export" }
  }
  if (candidate.version !== WORKSPACE_EXPORT_VERSION) {
    return {
      ok: false,
      error: `Unsupported export version ${String(candidate.version)}`,
    }
  }
  if (!Array.isArray(candidate.nodes) || !Array.isArray(candidate.edges)) {
    return { ok: false, error: "Export is missing nodes or edges" }
  }

  return {
    ok: true,
    file: {
      kind: WORKSPACE_EXPORT_KIND,
      version: WORKSPACE_EXPORT_VERSION,
      exportedAt:
        typeof candidate.exportedAt === "string"
          ? candidate.exportedAt
          : new Date().toISOString(),
      title:
        typeof candidate.title === "string" && candidate.title.trim()
          ? candidate.title
          : "Imported workspace",
      nodes: candidate.nodes as Node[],
      edges: candidate.edges as Edge[],
      viewport: candidate.viewport,
      tools:
        typeof candidate.tools === "object" && candidate.tools !== null
          ? (candidate.tools as Record<string, CompiledTool>)
          : {},
    },
  }
}

/** Suggested filename for an export download. */
export const workspaceExportFilename = (title: string): string => {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
  return `${slug || "workspace"}.compileflow.json`
}
