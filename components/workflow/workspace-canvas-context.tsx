"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

import type { FlowNodeKind } from "@/lib/flow/canvas-types"
import {
  ensureActiveWorkspace,
  writeActiveWorkspaceId,
} from "@/lib/flow/workspace-store"

export type AddNodeRequest = {
  kind?: FlowNodeKind
  engineKind?: string
}

type WorkspaceCanvasContextValue = {
  activeWorkspaceId: string | null
  setActiveWorkspaceId: (id: string) => void
  ready: boolean
  nodeCount: number
  setNodeCount: (count: number) => void
  workspacesRevision: number
  bumpWorkspacesRevision: () => void
  requestAddNode: (request?: AddNodeRequest) => void
  registerAddNodeHandler: (handler: ((request?: AddNodeRequest) => void) | null) => void
}

const WorkspaceCanvasContext = createContext<WorkspaceCanvasContextValue | null>(
  null,
)

export const WorkspaceCanvasProvider = ({
  children,
}: {
  children: ReactNode
}) => {
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(
    null,
  )
  const [ready, setReady] = useState(false)
  const [nodeCount, setNodeCount] = useState(0)
  const [workspacesRevision, setWorkspacesRevision] = useState(0)
  const addNodeHandlerRef = useRef<((request?: AddNodeRequest) => void) | null>(
    null,
  )

  useEffect(() => {
    let cancelled = false
    void ensureActiveWorkspace().then((workspace) => {
      if (cancelled) return
      setActiveWorkspaceIdState(workspace.id)
      setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const setActiveWorkspaceId = useCallback((id: string) => {
    writeActiveWorkspaceId(id)
    setActiveWorkspaceIdState(id)
  }, [])

  const bumpWorkspacesRevision = useCallback(() => {
    setWorkspacesRevision((value) => value + 1)
  }, [])

  const registerAddNodeHandler = useCallback(
    (handler: ((request?: AddNodeRequest) => void) | null) => {
      addNodeHandlerRef.current = handler
    },
    [],
  )

  const requestAddNode = useCallback((request?: AddNodeRequest) => {
    addNodeHandlerRef.current?.(request)
  }, [])

  const value = useMemo(
    () => ({
      activeWorkspaceId,
      setActiveWorkspaceId,
      ready,
      nodeCount,
      setNodeCount,
      workspacesRevision,
      bumpWorkspacesRevision,
      requestAddNode,
      registerAddNodeHandler,
    }),
    [
      activeWorkspaceId,
      setActiveWorkspaceId,
      ready,
      nodeCount,
      workspacesRevision,
      bumpWorkspacesRevision,
      requestAddNode,
      registerAddNodeHandler,
    ],
  )

  return (
    <WorkspaceCanvasContext.Provider value={value}>
      {children}
    </WorkspaceCanvasContext.Provider>
  )
}

export const useWorkspaceCanvas = () => {
  const context = useContext(WorkspaceCanvasContext)
  if (!context) {
    throw new Error("useWorkspaceCanvas must be used within WorkspaceCanvasProvider")
  }
  return context
}
