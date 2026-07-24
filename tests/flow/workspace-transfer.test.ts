import { describe, expect, it } from "vitest"
import type { Node } from "@xyflow/react"

import {
  collectSpiderRunIds,
  parseWorkspaceExport,
  serializeWorkspaceExport,
  workspaceExportFilename,
  WORKSPACE_EXPORT_KIND,
  WORKSPACE_EXPORT_VERSION,
} from "@/lib/flow/workspace-transfer"
import type { CompiledTool } from "@/lib/workflow/content-types"

const spiderNode = (id: string, runId?: string): Node => ({
  id,
  type: "spider",
  position: { x: 0, y: 0 },
  data: { kind: "spider", runId },
})

const factoryNode = (id: string, embeddedRunId?: string): Node => ({
  id,
  type: "discover-factory",
  position: { x: 0, y: 0 },
  data: {
    kind: "discover-factory",
    embeddedSpider: embeddedRunId ? { runId: embeddedRunId } : null,
  },
})

const tool: CompiledTool = {
  id: "tool_run-1",
  version: 1,
  source: "return []",
  createdAt: new Date().toISOString(),
} as unknown as CompiledTool

describe("collectSpiderRunIds", () => {
  it("collects runIds from detached spiders and embedded factory spiders", () => {
    const ids = collectSpiderRunIds([
      spiderNode("s1", "run-1"),
      spiderNode("s2"),
      factoryNode("f1", "run-2"),
      factoryNode("f2"),
    ])
    expect(ids.sort()).toEqual(["run-1", "run-2"])
  })

  it("deduplicates repeated runIds", () => {
    const ids = collectSpiderRunIds([
      spiderNode("s1", "run-1"),
      factoryNode("f1", "run-1"),
    ])
    expect(ids).toEqual(["run-1"])
  })
})

describe("export/import round-trip", () => {
  it("serializes and re-parses without losing data", () => {
    const file = serializeWorkspaceExport(
      {
        title: "My scraper",
        nodes: [spiderNode("s1", "run-1")],
        edges: [{ id: "e1", source: "a", target: "s1" }],
        viewport: { x: 1, y: 2, zoom: 0.5 },
      },
      { "run-1": tool },
    )

    const parsed = parseWorkspaceExport(JSON.stringify(file))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.file.kind).toBe(WORKSPACE_EXPORT_KIND)
    expect(parsed.file.version).toBe(WORKSPACE_EXPORT_VERSION)
    expect(parsed.file.title).toBe("My scraper")
    expect(parsed.file.nodes).toHaveLength(1)
    expect(parsed.file.edges).toHaveLength(1)
    expect(parsed.file.viewport).toEqual({ x: 1, y: 2, zoom: 0.5 })
    expect(parsed.file.tools["run-1"]).toEqual(tool)
  })
})

describe("parseWorkspaceExport validation", () => {
  it("rejects invalid JSON", () => {
    const result = parseWorkspaceExport("not json {")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toMatch(/JSON/)
  })

  it("rejects JSON that is not a workspace export", () => {
    expect(parseWorkspaceExport(JSON.stringify({ foo: 1 })).ok).toBe(false)
    expect(parseWorkspaceExport(JSON.stringify(null)).ok).toBe(false)
    expect(parseWorkspaceExport(JSON.stringify([1, 2])).ok).toBe(false)
  })

  it("rejects unsupported versions", () => {
    const result = parseWorkspaceExport(
      JSON.stringify({
        kind: WORKSPACE_EXPORT_KIND,
        version: 999,
        nodes: [],
        edges: [],
      }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error).toMatch(/version/)
  })

  it("rejects exports missing nodes or edges", () => {
    const result = parseWorkspaceExport(
      JSON.stringify({
        kind: WORKSPACE_EXPORT_KIND,
        version: WORKSPACE_EXPORT_VERSION,
        nodes: "nope",
      }),
    )
    expect(result.ok).toBe(false)
  })

  it("fills defaults for missing optional fields", () => {
    const result = parseWorkspaceExport(
      JSON.stringify({
        kind: WORKSPACE_EXPORT_KIND,
        version: WORKSPACE_EXPORT_VERSION,
        nodes: [],
        edges: [],
      }),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.file.title).toBe("Imported workspace")
    expect(result.file.tools).toEqual({})
  })
})

describe("workspaceExportFilename", () => {
  it("slugifies the title", () => {
    expect(workspaceExportFilename("My Scraper: v2!")).toBe(
      "my-scraper-v2.compileflow.json",
    )
  })

  it("falls back for empty titles", () => {
    expect(workspaceExportFilename("  ")).toBe("workspace.compileflow.json")
  })
})
