import { describe, expect, it } from "vitest"
import type { Node } from "@xyflow/react"

import {
  CANVAS_HISTORY_LIMIT,
  canRedo,
  canUndo,
  createCanvasHistory,
  pushSnapshot,
  redoCanvasHistory,
  undoCanvasHistory,
  type CanvasSnapshot,
} from "@/lib/flow/canvas-history"

const snap = (ids: string[]): CanvasSnapshot => ({
  nodes: ids.map(
    (id): Node => ({ id, type: "text", position: { x: 0, y: 0 }, data: {} }),
  ),
  edges: [],
})

describe("canvas history", () => {
  it("starts empty with nothing to undo or redo", () => {
    const history = createCanvasHistory()
    expect(canUndo(history)).toBe(false)
    expect(canRedo(history)).toBe(false)
    expect(undoCanvasHistory(history, snap(["a"]))).toBeNull()
    expect(redoCanvasHistory(history, snap(["a"]))).toBeNull()
  })

  it("undo restores the last snapshot and moves present to redo", () => {
    const before = snap(["a"])
    const present = snap(["a", "b"])
    const history = pushSnapshot(createCanvasHistory(), before)

    const undone = undoCanvasHistory(history, present)
    expect(undone).not.toBeNull()
    expect(undone!.snapshot).toBe(before)
    expect(canUndo(undone!.history)).toBe(false)
    expect(canRedo(undone!.history)).toBe(true)

    const redone = redoCanvasHistory(undone!.history, undone!.snapshot)
    expect(redone).not.toBeNull()
    expect(redone!.snapshot).toBe(present)
    expect(canUndo(redone!.history)).toBe(true)
    expect(canRedo(redone!.history)).toBe(false)
  })

  it("pushing a snapshot clears the redo stack", () => {
    const first = snap(["a"])
    const second = snap(["a", "b"])
    let history = pushSnapshot(createCanvasHistory(), first)

    const undone = undoCanvasHistory(history, second)!
    expect(canRedo(undone.history)).toBe(true)

    history = pushSnapshot(undone.history, snap(["c"]))
    expect(canRedo(history)).toBe(false)
  })

  it("caps the undo stack at the history limit", () => {
    let history = createCanvasHistory()
    for (let i = 0; i < CANVAS_HISTORY_LIMIT + 10; i++) {
      history = pushSnapshot(history, snap([`node-${i}`]))
    }
    expect(history.past.length).toBe(CANVAS_HISTORY_LIMIT)
    // Oldest entries fall off the front.
    expect(history.past[0].nodes[0].id).toBe("node-10")
  })

  it("supports multiple sequential undos back to the origin", () => {
    const states = [snap([]), snap(["a"]), snap(["a", "b"])]
    let history = createCanvasHistory()
    history = pushSnapshot(history, states[0])
    history = pushSnapshot(history, states[1])

    const undo1 = undoCanvasHistory(history, states[2])!
    expect(undo1.snapshot).toBe(states[1])
    const undo2 = undoCanvasHistory(undo1.history, undo1.snapshot)!
    expect(undo2.snapshot).toBe(states[0])
    expect(canUndo(undo2.history)).toBe(false)
  })
})
