"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import type { Edge, Node, Viewport } from "@xyflow/react"

import { syncCanvasNodeCounter } from "@/lib/flow/canvas-id"
import {
  createDebouncedWorkspaceWriter,
  getWorkspace,
  type DebouncedWorkspaceWriter,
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
} => {
  const writer = useMemo(
    () => createDebouncedWorkspaceWriter(workspaceId),
    [workspaceId],
  )
  const [persistenceEnabled, setPersistenceEnabled] = useState(false)
  const onHydratedRef = useRef(onHydrated)
  onHydratedRef.current = onHydrated

  useEffect(() => {
    let cancelled = false
    setPersistenceEnabled(false)
    writer.cancel()

    void getWorkspace(workspaceId).then((stored) => {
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
      setPersistenceEnabled(true)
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

  return { writer, persistenceEnabled }
}
