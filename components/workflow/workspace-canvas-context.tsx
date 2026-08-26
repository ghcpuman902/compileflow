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
  getWorkspace,
  renameWorkspace,
  writeActiveWorkspaceId,
} from "@/lib/flow/workspace-store"

export type AddNodeRequest = {
  kind?: FlowNodeKind
  engineKind?: string
}

export type InspectPanelControls = {
  isOpen: boolean
  /** True when a spider or formula was inspected this session and can be re-opened. */
  canOpen: boolean
  toggle: () => void
}

type WorkspaceCanvasContextValue = {
  activeWorkspaceId: string | null
  setActiveWorkspaceId: (id: string) => void
  ready: boolean
  /** True when IndexedDB is unavailable — work will not be persisted. */
  storageUnavailable: boolean
  activeWorkspaceTitle: string
  renameActiveWorkspace: (title: string) => Promise<void>
  nodeCount: number
  setNodeCount: (count: number) => void
  workspacesRevision: number
  bumpWorkspacesRevision: () => void
  requestAddNode: (request?: AddNodeRequest) => void
  registerAddNodeHandler: (handler: ((request?: AddNodeRequest) => void) | null) => void
  /** Right-side inspect panel (registered by the canvas). */
  inspectPanel: InspectPanelControls
  registerInspectPanelControls: (controls: InspectPanelControls | null) => void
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
  const [storageUnavailable, setStorageUnavailable] = useState(false)
  const [activeWorkspaceTitle, setActiveWorkspaceTitle] = useState("Untitled")
  const [nodeCount, setNodeCount] = useState(0)
  const [workspacesRevision, setWorkspacesRevision] = useState(0)
  const addNodeHandlerRef = useRef<((request?: AddNodeRequest) => void) | null>(
    null,
  )
  const inspectToggleRef = useRef<(() => void) | null>(null)
  const [inspectPanelMeta, setInspectPanelMeta] = useState({
    isOpen: false,
    canOpen: false,
  })

  useEffect(() => {
    let cancelled = false
    void ensureActiveWorkspace()
      .then((workspace) => {
        if (cancelled) return
        setActiveWorkspaceIdState(workspace.id)
        setActiveWorkspaceTitle(workspace.title)
        setReady(true)
      })
      .catch(() => {
        if (cancelled) return
        setStorageUnavailable(true)
        setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Keep the title in sync when the active workspace changes or when the
  // sidebar renames/edits workspaces (revision bump).
  useEffect(() => {
    if (!activeWorkspaceId) return
    let cancelled = false
    void getWorkspace(activeWorkspaceId)
      .then((workspace) => {
        if (cancelled || !workspace) return
        setActiveWorkspaceTitle(workspace.title)
      })
      .catch(() => {
        // storage failure already surfaced via storageUnavailable
      })
    return () => {
      cancelled = true
    }
  }, [activeWorkspaceId, workspacesRevision])

  const setActiveWorkspaceId = useCallback((id: string) => {
    writeActiveWorkspaceId(id)
    setActiveWorkspaceIdState(id)
  }, [])

  const bumpWorkspacesRevision = useCallback(() => {
    setWorkspacesRevision((value) => value + 1)
  }, [])

  const renameActiveWorkspace = useCallback(
    async (title: string) => {
      if (!activeWorkspaceId) return
      const trimmed = title.trim()
      if (!trimmed) return
      const updated = await renameWorkspace(activeWorkspaceId, trimmed)
      if (updated) {
        setActiveWorkspaceTitle(updated.title)
        setWorkspacesRevision((value) => value + 1)
      }
    },
    [activeWorkspaceId],
  )

  const registerAddNodeHandler = useCallback(
    (handler: ((request?: AddNodeRequest) => void) | null) => {
      addNodeHandlerRef.current = handler
    },
    [],
  )

  const requestAddNode = useCallback((request?: AddNodeRequest) => {
    addNodeHandlerRef.current?.(request)
  }, [])

  const registerInspectPanelControls = useCallback(
    (controls: InspectPanelControls | null) => {
      inspectToggleRef.current = controls?.toggle ?? null
      setInspectPanelMeta({
        isOpen: controls?.isOpen ?? false,
        canOpen: controls?.canOpen ?? false,
      })
    },
    [],
  )

  const toggleInspectPanel = useCallback(() => {
    inspectToggleRef.current?.()
  }, [])

  const inspectPanel = useMemo<InspectPanelControls>(
    () => ({
      isOpen: inspectPanelMeta.isOpen,
      canOpen: inspectPanelMeta.canOpen,
      toggle: toggleInspectPanel,
    }),
    [inspectPanelMeta.canOpen, inspectPanelMeta.isOpen, toggleInspectPanel],
  )

  const value = useMemo(
    () => ({
      activeWorkspaceId,
      setActiveWorkspaceId,
      ready,
      storageUnavailable,
      activeWorkspaceTitle,
      renameActiveWorkspace,
      nodeCount,
      setNodeCount,
      workspacesRevision,
      bumpWorkspacesRevision,
      requestAddNode,
      registerAddNodeHandler,
      inspectPanel,
      registerInspectPanelControls,
    }),
    [
      activeWorkspaceId,
      setActiveWorkspaceId,
      ready,
      storageUnavailable,
      activeWorkspaceTitle,
      renameActiveWorkspace,
      nodeCount,
      workspacesRevision,
      bumpWorkspacesRevision,
      requestAddNode,
      registerAddNodeHandler,
      inspectPanel,
      registerInspectPanelControls,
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
