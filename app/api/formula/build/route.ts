import { NextResponse } from "next/server"

import {
  createTransformFactoryAgent,
  transformCompilePrompt,
} from "@/lib/factory/transform-agent"
import { ndjsonResponse } from "@/lib/workflow/ndjson"
import type { BuildStreamEvent } from "@/lib/workflow/pipeline-events"

export const runtime = "nodejs"
export const maxDuration = 120

const SAMPLE_MAX_CHARS = 80_000

const previewValue = (value: unknown, max = 4000): string => {
  try {
    const text = typeof value === "string" ? value : JSON.stringify(value, null, 2)
    return text.length > max ? `${text.slice(0, max)}…` : text
  } catch {
    return String(value)
  }
}

type FormulaBuildArtifact = {
  source: string
  lastOutput?: unknown
  lastTest?: {
    ok: boolean
    outputPreview?: string
    logs: string[]
    error?: string
  }
}

export async function POST(request: Request) {
  let body: {
    intent?: unknown
    sample?: unknown
  }
  try {
    body = (await request.json()) as { intent?: unknown; sample?: unknown }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const intent = typeof body.intent === "string" ? body.intent.trim() : ""
  if (!intent) {
    return NextResponse.json({ error: "intent is required" }, { status: 400 })
  }

  let sample: unknown = body.sample ?? null
  try {
    const serialized = JSON.stringify(sample)
    if (serialized.length > SAMPLE_MAX_CHARS) {
      return NextResponse.json(
        { error: "Sample is too large — play a smaller upstream output" },
        { status: 400 },
      )
    }
    sample = JSON.parse(serialized)
  } catch {
    return NextResponse.json(
      { error: "Sample must be JSON-serialisable" },
      { status: 400 },
    )
  }

  return ndjsonResponse<BuildStreamEvent<FormulaBuildArtifact>>(async (emit) => {
    emit({ type: "progress", step: "start", detail: "Starting formula factory…" })

    const { agent, session } = createTransformFactoryAgent({
      intent,
      sample,
      onProgress: (event) => emit({ type: "progress", ...event }),
    })

    try {
      await agent.generate({
        prompt: transformCompilePrompt(intent),
        abortSignal: request.signal,
      })
    } catch (error) {
      if (request.signal.aborted) {
        emit({ type: "error", error: "Stopped by user" })
        return
      }
      emit({
        type: "error",
        error: error instanceof Error ? error.message : String(error),
      })
      return
    }

    if (!session.frozen || !session.source) {
      emit({
        type: "error",
        error:
          session.lastRun?.error ??
          "Factory finished without freezing a transform. Try a clearer intent.",
      })
      return
    }

    emit({
      type: "result",
      artifact: {
        source: session.source,
        lastOutput: session.lastRun?.output,
        lastTest: {
          ok: session.sampleRanOk,
          outputPreview: previewValue(session.lastRun?.output),
          logs: session.lastRun?.logs ?? [],
          error: session.lastRun?.error,
        },
      },
    })
  })
}
