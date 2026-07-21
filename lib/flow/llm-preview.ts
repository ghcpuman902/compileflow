import { parsePartialJson } from "ai"

import type { LlmOutputMethod } from "@/lib/flow/llm-request"
import {
  resolvePreviewFromText,
  type PreviewContent,
} from "@/lib/flow/preview-content"

export const resolveStreamingLlmPreview = async (
  text: string,
  outputMethod: LlmOutputMethod,
): Promise<PreviewContent> => {
  const trimmed = text.trim()
  if (!trimmed) {
    return {
      slice: {
        kind: "text",
        body: "Streaming response…",
      },
    }
  }

  if (outputMethod === "json") {
    const { value, state } = await parsePartialJson(trimmed)
    if (value !== undefined && state !== "failed-parse") {
      return resolvePreviewFromText(JSON.stringify(value, null, 2))
    }
    return {
      slice: {
        kind: "text",
        body: trimmed,
        title: "Streaming JSON…",
      },
    }
  }

  return {
    slice: {
      kind: "text",
      body: trimmed,
      title: "Streaming…",
    },
  }
}

export const resolveLlmPreviewContent = async (
  preview: string | undefined,
  options: {
    streaming?: boolean
    outputMethod?: LlmOutputMethod
  },
): Promise<PreviewContent> => {
  const trimmed = preview?.trim()
  if (!trimmed) {
    return {
      slice: {
        kind: "text",
        body: options.streaming
          ? "Streaming response…"
          : "Run the LLM node to generate output, then preview it here.",
      },
    }
  }

  if (options.streaming) {
    return resolveStreamingLlmPreview(trimmed, options.outputMethod ?? "text")
  }

  return resolvePreviewFromText(trimmed)
}
