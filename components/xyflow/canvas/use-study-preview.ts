"use client"

import { useEffect, useState } from "react"

import type { PreviewContent } from "@/lib/flow/preview-content"
import {
  isStudyPreviewMode,
  type PreviewMode,
} from "@/lib/flow/preview-modes"

type StudyPreviewState = {
  loading: boolean
  error: string | null
  content: PreviewContent | null
}

export const useStudyPreview = (params: {
  mode: PreviewMode
  rawText: string
  enabled: boolean
}): StudyPreviewState => {
  const { mode, rawText, enabled } = params
  const [state, setState] = useState<StudyPreviewState>({
    loading: false,
    error: null,
    content: null,
  })

  useEffect(() => {
    if (!enabled || !isStudyPreviewMode(mode)) {
      setState({ loading: false, error: null, content: null })
      return
    }

    let cancelled = false
    setState({ loading: true, error: null, content: null })

    void (async () => {
      try {
        const response = await fetch("/api/preview/study", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: rawText }),
        })
        const payload = (await response.json()) as {
          ok?: boolean
          error?: string
          docs?: Array<{ url: string; title: string; content: string }>
        }

        if (cancelled) return

        if (!response.ok || !payload.ok) {
          setState({
            loading: false,
            error: payload.error ?? `Study failed (${response.status})`,
            content: null,
          })
          return
        }

        const docs = payload.docs ?? []
        if (docs.length === 0) {
          setState({
            loading: false,
            error: "No page content returned from study.",
            content: null,
          })
          return
        }

        if (docs.length === 1) {
          const doc = docs[0]
          setState({
            loading: false,
            error: null,
            content: {
              title: doc.title || doc.url,
              slice: {
                kind: "studied-page",
                title: doc.title || doc.url,
                documentUrl: doc.url,
                body: doc.content || "(empty)",
              },
            },
          })
          return
        }

        setState({
          loading: false,
          error: null,
          content: {
            title: `${docs.length} pages`,
            items: docs.map((doc, index) => ({
              kind: "studied-page" as const,
              title: doc.title || `Page ${index + 1}`,
              documentUrl: doc.url,
              body: doc.content || doc.url,
            })),
          },
        })
      } catch (error) {
        if (cancelled) return
        setState({
          loading: false,
          error: error instanceof Error ? error.message : "Study failed",
          content: null,
        })
      }
    })()

    return () => {
      cancelled = true
    }
  }, [enabled, mode, rawText])

  return state
}
