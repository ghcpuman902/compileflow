"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import type { Edge, Node, Viewport } from "@xyflow/react"

import { syncCanvasNodeCounter } from "@/lib/flow/canvas-id"
import {
  createDebouncedWorkspaceWriter,
  getWorkspace,
  migrateLegacyDiscoverSample,
  saveWorkspace,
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
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(workspaceId)
  if (activeWorkspaceId !== workspaceId) {
    setActiveWorkspaceId(workspaceId)
    setSaveState("idle")
    setHydratedForId(null)
  }

  const writer = useMemo(
    () =>
      createDebouncedWorkspaceWriter(workspaceId, 300, (state) => {
        setSaveState((prev) => (prev === state ? prev : state))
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
    writer.cancel()

    void getWorkspace(workspaceId)
      .then(async (stored) => {
        if (cancelled) return
        if (stored) {
          const migrated = migrateLegacyDiscoverSample(stored)
          if (migrated !== stored) {
            await saveWorkspace(migrated)
          }
          if (cancelled) return
          syncCanvasNodeCounter(migrated.nodes.map((node) => node.id))
          setNodes(migrated.nodes)
          setEdges(migrated.edges)
          onHydratedRef.current?.(migrated.viewport)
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
        setSaveState("error")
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
