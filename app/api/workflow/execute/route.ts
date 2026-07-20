import { NextResponse } from "next/server"

import { ensureEngineBootstrapped } from "@/lib/engine/bootstrap"
import { executeWorkflow } from "@/lib/engine/executor/executor"
import type { WorkflowGraph } from "@/lib/engine/graph/ir"

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      graph?: WorkflowGraph
      stopAt?: string[]
    }
    if (!body.graph?.nodes || !body.graph?.edges) {
      return NextResponse.json(
        { ok: false, error: "Missing graph" },
        { status: 400 },
      )
    }
    ensureEngineBootstrapped()
    const result = await executeWorkflow(body.graph, {
      stopAt: body.stopAt,
    })
    return NextResponse.json({ ok: result.ok, result })
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    )
  }
}
