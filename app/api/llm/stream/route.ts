import {
  createTextStreamResponse,
  Output,
  streamText,
  toTextStream,
} from "ai"

import { DEFAULT_CHAT_MODEL } from "@/lib/integrations/models"
import {
  buildLlmSystemPrompt,
  buildLlmUserPrompt,
  type LlmOutputMethod,
  type LlmReasoningLevel,
} from "@/lib/flow/llm-request"

export const maxDuration = 60

const parseRequest = async (request: Request) => {
  const body = (await request.json()) as {
    prompt?: unknown
    inputText?: unknown
    reasoningLevel?: unknown
    outputMethod?: unknown
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : ""
  const inputText =
    typeof body.inputText === "string" ? body.inputText.trim() : ""
  const reasoningLevel =
    body.reasoningLevel === "low" ||
    body.reasoningLevel === "high" ||
    body.reasoningLevel === "none"
      ? body.reasoningLevel
      : "none"
  const outputMethod: LlmOutputMethod =
    body.outputMethod === "json" ? "json" : "text"

  if (!prompt) {
    return { error: "Prompt is required" as const }
  }

  return {
    prompt,
    inputText: inputText || "No input provided.",
    reasoningLevel: reasoningLevel as LlmReasoningLevel,
    outputMethod,
  }
}

export async function POST(request: Request) {
  try {
    const parsed = await parseRequest(request)
    if ("error" in parsed) {
      return Response.json({ error: parsed.error }, { status: 400 })
    }

    const { prompt, inputText, reasoningLevel, outputMethod } = parsed

    const result = streamText({
      model: DEFAULT_CHAT_MODEL,
      system: buildLlmSystemPrompt({ prompt, reasoningLevel, outputMethod }),
      prompt: buildLlmUserPrompt(inputText),
      output: outputMethod === "json" ? Output.json() : Output.text(),
    })

    return createTextStreamResponse({
      headers: {
        "X-Compileflow-Output-Method": outputMethod,
      },
      stream: toTextStream({ stream: result.stream }),
    })
  } catch (error) {
    console.error("LLM stream error:", error)
    const message = error instanceof Error ? error.message : String(error)
    return Response.json({ error: message }, { status: 500 })
  }
}
