/**
 * Pure undo/redo history stack for the canvas graph.
 * Snapshots hold node/edge arrays; React Flow updates are immutable so
 * storing references is safe.
 */
import type { Edge, Node } from "@xyflow/react"

export type CanvasSnapshot = {
  nodes: Node[]
  edges: Edge[]
}

export type CanvasHistory = {
  past: CanvasSnapshot[]
  future: CanvasSnapshot[]
}

export const CANVAS_HISTORY_LIMIT = 100

export const createCanvasHistory = (): CanvasHistory => ({
  past: [],
  future: [],
})

/** Record a snapshot taken BEFORE a structural change. Clears the redo stack. */
export const pushSnapshot = (
  history: CanvasHistory,
  snapshot: CanvasSnapshot,
): CanvasHistory => ({
  past: [...history.past.slice(-(CANVAS_HISTORY_LIMIT - 1)), snapshot],
  future: [],
})

/**
 * Undo: restore the most recent snapshot; the current state moves to the redo
 * stack. Returns null when there is nothing to undo.
 */
export const undoCanvasHistory = (
  history: CanvasHistory,
  present: CanvasSnapshot,
): { history: CanvasHistory; snapshot: CanvasSnapshot } | null => {
  const previous = history.past[history.past.length - 1]
  if (!previous) return null
  return {
    history: {
      past: history.past.slice(0, -1),
      future: [...history.future, present],
    },
    snapshot: previous,
  }
}

/**
 * Redo: restore the most recently undone snapshot; the current state moves
 * back to the undo stack. Returns null when there is nothing to redo.
 */
export const redoCanvasHistory = (
  history: CanvasHistory,
  present: CanvasSnapshot,
): { history: CanvasHistory; snapshot: CanvasSnapshot } | null => {
  const next = history.future[history.future.length - 1]
  if (!next) return null
  return {
    history: {
      past: [...history.past, present],
      future: history.future.slice(0, -1),
    },
    snapshot: next,
  }
}

export const canUndo = (history: CanvasHistory): boolean => history.past.length > 0

export const canRedo = (history: CanvasHistory): boolean => history.future.length > 0
