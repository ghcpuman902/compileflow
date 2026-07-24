/**
 * Read/write frozen extractor tools by runId.
 * Used by workspace export (embed tool source) and import (restore the tool
 * into the server cache so the spider can run without a rebuild).
 */
import { NextResponse } from "next/server"

import { cacheGet, cacheSet } from "@/lib/cache/fs-cache"
import type { CompiledTool } from "@/lib/workflow/content-types"

export async function GET(request: Request) {
  const runId = new URL(request.url).searchParams.get("runId")?.trim()
  if (!runId) {
    return NextResponse.json({ error: "runId is required" }, { status: 400 })
  }

  const tool = await cacheGet<CompiledTool>("tools", `tool_${runId}`)
  if (!tool) {
    return NextResponse.json(
      { error: "No frozen tool for this runId" },
      { status: 404 },
    )
  }
  return NextResponse.json({ ok: true, tool })
}

const isCompiledTool = (value: unknown): value is CompiledTool => {
  if (typeof value !== "object" || value === null) return false
  const tool = value as Partial<CompiledTool>
  return (
    typeof tool.id === "string" &&
    typeof tool.source === "string" &&
    typeof tool.version === "number" &&
    tool.family === "collection"
  )
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      runId?: string
      tool?: unknown
    }
    const runId = typeof body.runId === "string" ? body.runId.trim() : ""
    if (!runId) {
      return NextResponse.json({ error: "runId is required" }, { status: 400 })
    }
    if (!isCompiledTool(body.tool)) {
      return NextResponse.json(
        { error: "tool must be a CompiledTool" },
        { status: 400 },
      )
    }

    const existing = await cacheGet<CompiledTool>("tools", `tool_${runId}`)
    if (!existing) {
      await cacheSet("tools", `tool_${runId}`, body.tool)
    }
    return NextResponse.json({ ok: true, restored: !existing })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error"
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
