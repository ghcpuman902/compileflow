"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import type { Edge, Node, Viewport } from "@xyflow/react"

import { syncCanvasNodeCounter } from "@/lib/flow/canvas-id"
import {
  createDebouncedWorkspaceWriter,
  getWorkspace,
  type DebouncedWorkspaceWriter,
  type WorkspaceSaveState,
} from "@/lib/flow/workspace-store"

type UseCanvasGraphPersistenceArgs = {
  workspaceId: string
  nodes: Node[]
  edges: Edge[]
  setNodes: React.Dispatch<React.SetStateAction<Node[]>>
  setEdges: React.Dispatch<React.SetStateAction<Edge[]>>
  onHydrated?: (viewport: Viewport | undefined) => void
}

export const useCanvasGraphPersistence = ({
  workspaceId,
  nodes,
  edges,
  setNodes,
  setEdges,
  onHydrated,
}: UseCanvasGraphPersistenceArgs): {
  writer: DebouncedWorkspaceWriter
  persistenceEnabled: boolean
  saveState: WorkspaceSaveState
} => {
  const [saveState, setSaveState] = useState<WorkspaceSaveState>("idle")
  const [hydratedForId, setHydratedForId] = useState<string | null>(null)

  // Keep the writer identity stable across renders: only recreate when the
  // workspace changes. Route status updates through a ref so setState never
  // appears in the writer's useMemo deps (which would remount hydrate logic).
  const saveStateHandlerRef = useRef<(state: WorkspaceSaveState) => void>(
    () => {},
  )
  useEffect(() => {
    saveStateHandlerRef.current = (next) => {
      setSaveState((prev) => (prev === next ? prev : next))
    }
  })

  const writer = useMemo(
    () =>
      createDebouncedWorkspaceWriter(workspaceId, 300, (state) => {
        saveStateHandlerRef.current(state)
      }),
    [workspaceId],
  )

  const persistenceEnabled = hydratedForId === workspaceId
  const onHydratedRef = useRef(onHydrated)
  useEffect(() => {
    onHydratedRef.current = onHydrated
  }, [onHydrated])

  useEffect(() => {
    let cancelled = false
    setSaveState("idle")
    writer.cancel()

    void getWorkspace(workspaceId)
      .then((stored) => {
        if (cancelled) return
        if (stored) {
          syncCanvasNodeCounter(stored.nodes.map((node) => node.id))
          setNodes(stored.nodes)
          setEdges(stored.edges)
          onHydratedRef.current?.(stored.viewport)
        } else {
          setNodes([])
          setEdges([])
          onHydratedRef.current?.(undefined)
        }
        setHydratedForId(workspaceId)
      })
      .catch(() => {
        if (cancelled) return
        // IndexedDB unavailable — keep the canvas usable without persistence.
        setNodes([])
        setEdges([])
        onHydratedRef.current?.(undefined)
        saveStateHandlerRef.current("error")
        setHydratedForId(workspaceId)
      })

    return () => {
      cancelled = true
      writer.flush()
      writer.cancel()
    }
  }, [setEdges, setNodes, workspaceId, writer])

  useEffect(() => {
    if (!persistenceEnabled) return
    writer.schedule({ nodes, edges })
  }, [edges, nodes, persistenceEnabled, writer])

  useEffect(() => {
    const handlePageHide = () => writer.flush()

    window.addEventListener("pagehide", handlePageHide)
    return () => {
      window.removeEventListener("pagehide", handlePageHide)
      writer.flush()
      writer.cancel()
    }
  }, [writer])

  return { writer, persistenceEnabled, saveState }
}
