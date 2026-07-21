"use client"

import { useEffect, useState } from "react"

import type { LlmNodeData } from "@/lib/flow/canvas-types"
import { resolveLlmPreviewContent } from "@/lib/flow/llm-preview"
import type { PreviewContent } from "@/lib/flow/preview-content"

const emptyLlmPreview: PreviewContent = {
  slice: {
    kind: "text",
    body: "Run the LLM node to generate output, then preview it here.",
  },
}

export const useLlmPreviewContent = (data: LlmNodeData | null | undefined) => {
  const preview = data?.preview
  const streaming = data?.streaming
  const outputMethod = data?.outputMethod ?? "text"

  const [content, setContent] = useState<PreviewContent>(emptyLlmPreview)

  useEffect(() => {
    let cancelled = false

    void resolveLlmPreviewContent(preview, { streaming, outputMethod }).then(
      (resolved) => {
        if (!cancelled) setContent(resolved)
      },
    )

    return () => {
      cancelled = true
    }
  }, [outputMethod, preview, streaming])

  return content
}
