/**
 * Client-side workspace store (IndexedDB).
 * Replaces localStorage graph/viewport persistence with multi-workspace support.
 */
import type { Edge, Node, Viewport } from "@xyflow/react"

export const WORKSPACE_DB_NAME = "compileflow"
export const WORKSPACE_DB_VERSION = 1
export const WORKSPACE_STORE_NAME = "workspaces"
export const ACTIVE_WORKSPACE_KEY = "compileflow:activeWorkspaceId"

export type WorkspaceMeta = {
  id: string
  title: string
  updatedAt: string
  nodeCount: number
}

export type WorkspaceRecord = {
  id: string
  title: string
  updatedAt: string
  nodes: Node[]
  edges: Edge[]
  viewport?: Viewport
}

const isBrowser = () => typeof window !== "undefined" && typeof indexedDB !== "undefined"

const openDb = (): Promise<IDBDatabase> => {
  if (!isBrowser()) {
    return Promise.reject(new Error("IndexedDB unavailable"))
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(WORKSPACE_DB_NAME, WORKSPACE_DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(WORKSPACE_STORE_NAME)) {
        db.createObjectStore(WORKSPACE_STORE_NAME, { keyPath: "id" })
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error("Failed to open workspace DB"))
  })
}

const idbRequest = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed"))
  })

const toMeta = (record: WorkspaceRecord): WorkspaceMeta => ({
  id: record.id,
  title: record.title,
  updatedAt: record.updatedAt,
  nodeCount: record.nodes.length,
})

export const listWorkspaces = async (): Promise<WorkspaceMeta[]> => {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WORKSPACE_STORE_NAME, "readonly")
    const store = tx.objectStore(WORKSPACE_STORE_NAME)
    const request = store.getAll()

    request.onsuccess = () => {
      const records = (request.result as WorkspaceRecord[]) ?? []
      resolve(
        records
          .map(toMeta)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      )
    }
    request.onerror = () => reject(request.error ?? new Error("Failed to list workspaces"))
  })
}

export const getWorkspace = async (id: string): Promise<WorkspaceRecord | null> => {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WORKSPACE_STORE_NAME, "readonly")
    const store = tx.objectStore(WORKSPACE_STORE_NAME)
    const request = store.get(id)

    request.onsuccess = () => {
      resolve((request.result as WorkspaceRecord | undefined) ?? null)
    }
    request.onerror = () => reject(request.error ?? new Error("Failed to get workspace"))
  })
}

export const saveWorkspace = async (workspace: WorkspaceRecord): Promise<void> => {
  const db = await openDb()
  const tx = db.transaction(WORKSPACE_STORE_NAME, "readwrite")
  await idbRequest(
    tx.objectStore(WORKSPACE_STORE_NAME).put({
      ...workspace,
      updatedAt: workspace.updatedAt || new Date().toISOString(),
    }),
  )
}

export const createWorkspace = async (options?: {
  title?: string
  nodes?: Node[]
  edges?: Edge[]
  viewport?: Viewport
}): Promise<WorkspaceRecord> => {
  const now = new Date().toISOString()
  const record: WorkspaceRecord = {
    id: crypto.randomUUID(),
    title: options?.title?.trim() || "Untitled",
    updatedAt: now,
    nodes: options?.nodes ?? [],
    edges: options?.edges ?? [],
    viewport: options?.viewport,
  }
  await saveWorkspace(record)
  return record
}

export const deleteWorkspace = async (id: string): Promise<void> => {
  const db = await openDb()
  const tx = db.transaction(WORKSPACE_STORE_NAME, "readwrite")
  await idbRequest(tx.objectStore(WORKSPACE_STORE_NAME).delete(id))
}

export const duplicateWorkspace = async (
  id: string,
): Promise<WorkspaceRecord | null> => {
  const existing = await getWorkspace(id)
  if (!existing) return null
  return createWorkspace({
    title: `${existing.title} copy`,
    nodes: structuredClone(existing.nodes),
    edges: structuredClone(existing.edges),
    viewport: existing.viewport ? { ...existing.viewport } : undefined,
  })
}

export const renameWorkspace = async (id: string, title: string): Promise<WorkspaceRecord | null> => {
  const existing = await getWorkspace(id)
  if (!existing) return null
  const next: WorkspaceRecord = {
    ...existing,
    title: title.trim() || existing.title,
    updatedAt: new Date().toISOString(),
  }
  await saveWorkspace(next)
  return next
}

export const readActiveWorkspaceId = (): string | null => {
  if (typeof window === "undefined") return null
  try {
    return localStorage.getItem(ACTIVE_WORKSPACE_KEY)
  } catch {
    return null
  }
}

export const writeActiveWorkspaceId = (id: string): void => {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(ACTIVE_WORKSPACE_KEY, id)
  } catch {
    // ignore quota / private mode
  }
}

export type WorkspaceGraphPatch = {
  nodes?: Node[]
  edges?: Edge[]
  viewport?: Viewport
}

export type WorkspaceSaveState = "idle" | "dirty" | "saving" | "saved" | "error"

export type DebouncedWorkspaceWriter = {
  schedule: (patch: WorkspaceGraphPatch) => void
  flush: () => void
  cancel: () => void
}

/** Debounced partial updates to an existing workspace graph/viewport. */
export const createDebouncedWorkspaceWriter = (
  workspaceId: string,
  delayMs = 300,
  onSaveStateChange?: (state: WorkspaceSaveState) => void,
): DebouncedWorkspaceWriter => {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pending: WorkspaceGraphPatch = {}
  let writing: Promise<void> = Promise.resolve()

  const flush = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    const patch = pending
    pending = {}
    if (
      patch.nodes === undefined &&
      patch.edges === undefined &&
      patch.viewport === undefined
    ) {
      return
    }

    onSaveStateChange?.("saving")
    writing = writing
      .then(async () => {
        const existing = await getWorkspace(workspaceId)
        if (!existing) return
        const nodes = patch.nodes ?? existing.nodes
        const edges = patch.edges ?? existing.edges
        await saveWorkspace({
          ...existing,
          nodes,
          edges,
          viewport: patch.viewport ?? existing.viewport,
          updatedAt: new Date().toISOString(),
        })
        if (!timer) onSaveStateChange?.("saved")
      })
      .catch(() => {
        onSaveStateChange?.("error")
      })
  }

  return {
    schedule(patch) {
      pending = { ...pending, ...patch }
      onSaveStateChange?.("dirty")
      if (timer) clearTimeout(timer)
      timer = setTimeout(flush, delayMs)
    },
    flush,
    cancel() {
      if (timer) clearTimeout(timer)
      timer = null
      pending = {}
    },
  }
}

/**
 * Ensure at least one workspace exists and return the active id + record.
 * Creates a default empty workspace on first visit.
 */
export const ensureActiveWorkspace = async (): Promise<WorkspaceRecord> => {
  const existing = await listWorkspaces()
  const preferredId = readActiveWorkspaceId()

  if (preferredId) {
    const preferred = await getWorkspace(preferredId)
    if (preferred) return preferred
  }

  if (existing.length > 0) {
    const first = await getWorkspace(existing[0].id)
    if (first) {
      writeActiveWorkspaceId(first.id)
      return first
    }
  }

  const created = await createWorkspace({ title: "Untitled" })
  writeActiveWorkspaceId(created.id)
  return created
}
