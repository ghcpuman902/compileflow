import type { Viewport } from "@xyflow/react"

/** Kept for zoom clamps / fit defaults — graph+viewport now live in IndexedDB workspaces. */
export const DEFAULT_WORKFLOW_ID = "compile_flow_v0.1"

export const CANVAS_MIN_ZOOM = 0.15
export const CANVAS_MAX_ZOOM = 2

export const DEFAULT_CANVAS_VIEWPORT: Viewport = { x: 0, y: 0, zoom: 1 }

export const INITIAL_FIT_VIEW_OPTIONS = {
  padding: 0.55,
  maxZoom: 0.85,
  duration: 0,
} as const

export const clampCanvasZoom = (zoom: number) =>
  Math.min(CANVAS_MAX_ZOOM, Math.max(CANVAS_MIN_ZOOM, zoom))
