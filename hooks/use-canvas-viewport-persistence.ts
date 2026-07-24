"use client"

import { useCallback, useEffect, useRef } from "react"
import { useReactFlow, type Viewport } from "@xyflow/react"

import {
  DEFAULT_CANVAS_VIEWPORT,
  INITIAL_FIT_VIEW_OPTIONS,
} from "@/lib/flow/canvas-viewport-storage"
import type { DebouncedWorkspaceWriter } from "@/lib/flow/workspace-store"

type UseCanvasViewportPersistenceArgs = {
  writer: DebouncedWorkspaceWriter
  persistenceEnabled: boolean
  /** Viewport loaded from the workspace record (may be undefined). */
  hydratedViewport: Viewport | undefined | null
}

export const useCanvasViewportPersistence = ({
  writer,
  persistenceEnabled,
  hydratedViewport,
}: UseCanvasViewportPersistenceArgs) => {
  const { getViewport, fitView } = useReactFlow()
  const initialFitStartedRef = useRef(false)
  // `ready` is only read from the viewport-change callback, never rendered,
  // so a ref avoids extra renders and setState-in-effect churn.
  const readyRef = useRef(false)

  // Reset fit flag when workspace hydrate changes
  useEffect(() => {
    initialFitStartedRef.current = false
    readyRef.current = false
  }, [hydratedViewport])

  const defaultViewport = hydratedViewport ?? DEFAULT_CANVAS_VIEWPORT
  const shouldInitialFit = hydratedViewport == null && persistenceEnabled

  useEffect(() => {
    if (!persistenceEnabled) return
    if (!shouldInitialFit) {
      readyRef.current = true
      return
    }
    if (initialFitStartedRef.current) return
    initialFitStartedRef.current = true

    void fitView(INITIAL_FIT_VIEW_OPTIONS).then(() => {
      writer.schedule({ viewport: getViewport() })
      writer.flush()
      readyRef.current = true
    })
  }, [fitView, getViewport, persistenceEnabled, shouldInitialFit, writer])

  useEffect(() => {
    if (!persistenceEnabled) return
    const handlePageHide = () => writer.flush()

    window.addEventListener("pagehide", handlePageHide)
    return () => {
      window.removeEventListener("pagehide", handlePageHide)
    }
  }, [persistenceEnabled, writer])

  const handleViewportChange = useCallback(
    (viewport: Viewport) => {
      if (!persistenceEnabled || !readyRef.current) return
      writer.schedule({ viewport })
    },
    [persistenceEnabled, writer],
  )

  return {
    defaultViewport,
    handleViewportChange,
  }
}
