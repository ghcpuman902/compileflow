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

const IDLE_STATE: StudyPreviewState = {
  loading: false,
  error: null,
  content: null,
}

export const useStudyPreview = (params: {
  mode: PreviewMode
  rawText: string
  enabled: boolean
}): StudyPreviewState => {
  const { mode, rawText, enabled } = params
  const shouldLoad = enabled && isStudyPreviewMode(mode)
  const [state, setState] = useState<StudyPreviewState>(IDLE_STATE)

  useEffect(() => {
    if (!shouldLoad) return

    let cancelled = false

    void (async () => {
      setState({ loading: true, error: null, content: null })
      try {
        const response = await fetch("/api/preview/study", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: rawText }),
        })
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as {
            error?: string
          } | null
          if (cancelled) return
          setState({
            loading: false,
            error: payload?.error ?? `Study failed (${response.status})`,
            content: null,
          })
          return
        }
        const payload = (await response.json()) as {
          ok?: boolean
          error?: string
          docs?: Array<{ url: string; title: string; content: string }>
        }

        if (cancelled) return

        if (!payload.ok) {
          setState({
            loading: false,
            error: payload.error ?? "Study failed",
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
  }, [shouldLoad, rawText])

  if (!shouldLoad) return IDLE_STATE
  return state
}
