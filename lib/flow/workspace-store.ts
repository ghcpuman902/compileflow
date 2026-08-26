/**
 * Client-side workspace store (IndexedDB).
 * Replaces localStorage graph/viewport persistence with multi-workspace support.
 */
import type { Edge, Node, Viewport } from "@xyflow/react"

import {
  buildFlowPreset,
  FLOW_PRESETS,
  type FlowPresetId,
} from "@/lib/flow/flow-presets"
import { STARTER_WORKSPACE_IDS } from "@/lib/flow/starter-templates"
import { IANVISITS_CALENDAR_URL } from "@/lib/flow/starter-samples"
import type { UrlNodeData } from "@/lib/flow/canvas-types"

export const WORKSPACE_DB_NAME = "compileflow"
export const WORKSPACE_DB_VERSION = 1
export const WORKSPACE_STORE_NAME = "workspaces"
export const ACTIVE_WORKSPACE_KEY = "compileflow:activeWorkspaceId"
/** Anonymous owner key until auth — workspaces migrate to user id on login. */
export const LOCAL_OWNER_KEY = "compileflow:localOwnerKey"

export type WorkspaceMeta = {
  id: string
  title: string
  updatedAt: string
  nodeCount: number
  /** Set when workspace was seeded from a starter template. */
  starterTemplateId?: FlowPresetId
}

export type WorkspaceRecord = {
  id: string
  title: string
  updatedAt: string
  nodes: Node[]
  edges: Edge[]
  viewport?: Viewport
  starterTemplateId?: FlowPresetId
  /** Scoped to anonymous or authenticated user once login ships. */
  ownerKey?: string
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
  starterTemplateId: record.starterTemplateId,
})

/** Anonymous device owner until login — replace with session user id later. */
export const getOrCreateLocalOwnerKey = (): string => {
  if (typeof window === "undefined") return "anonymous"
  try {
    const existing = localStorage.getItem(LOCAL_OWNER_KEY)
    if (existing) return existing
    const created = crypto.randomUUID()
    localStorage.setItem(LOCAL_OWNER_KEY, created)
    return created
  } catch {
    return "anonymous"
  }
}

/** Resolve workspaces for the current owner (local now, user id after auth). */
export const getWorkspaceOwnerKey = (): string => getOrCreateLocalOwnerKey()

const matchesOwner = (record: WorkspaceRecord, ownerKey: string): boolean =>
  !record.ownerKey || record.ownerKey === ownerKey

const sortWorkspaces = (records: WorkspaceRecord[]): WorkspaceMeta[] =>
  records
    .map(toMeta)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

/**
 * Existing Discover starters still hold the old Open House listing URLs.
 * Rewrite those URL nodes to Ian Visits so local IndexedDB matches the
 * current default preset without wiping custom graphs.
 */
export const migrateLegacyDiscoverSample = (
  record: WorkspaceRecord,
): WorkspaceRecord => {
  if (record.starterTemplateId !== "discover") return record
  let changed = false
  const nodes = record.nodes.map((node) => {
    if (node.type !== "url") return node
    const url = (node.data as UrlNodeData).url ?? ""
    if (!url.includes("programme.openhouse.org.uk/listings")) return node
    changed = true
    return {
      ...node,
      data: { kind: "url", url: IANVISITS_CALENDAR_URL } satisfies UrlNodeData,
    }
  })
  if (!changed) return record
  return { ...record, nodes, updatedAt: new Date().toISOString() }
}

export const seedStarterWorkspaces = async (
  ownerKey: string,
): Promise<WorkspaceRecord[]> => {
  const now = Date.now()
  const records: WorkspaceRecord[] = []

  for (const [index, preset] of FLOW_PRESETS.entries()) {
    const center = preset.seedCenter ?? { x: 400, y: 300 }
    const graph = buildFlowPreset(preset.id, center)
    const nodes = graph.nodes.map((node) => ({ ...node, selected: false }))

    records.push({
      id: STARTER_WORKSPACE_IDS[preset.id],
      title: preset.label,
      updatedAt: new Date(now - index * 1000).toISOString(),
      nodes,
      edges: graph.edges,
      starterTemplateId: preset.id,
      ownerKey,
    })
  }

  for (const record of records) {
    await saveWorkspace(record)
  }

  return records
}

export const listWorkspaces = async (): Promise<WorkspaceMeta[]> => {
  const ownerKey = getWorkspaceOwnerKey()
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WORKSPACE_STORE_NAME, "readonly")
    const store = tx.objectStore(WORKSPACE_STORE_NAME)
    const request = store.getAll()

    request.onsuccess = () => {
      const records = ((request.result as WorkspaceRecord[]) ?? []).filter(
        (record) => matchesOwner(record, ownerKey),
      )
      resolve(sortWorkspaces(records))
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
  starterTemplateId?: FlowPresetId
  ownerKey?: string
}): Promise<WorkspaceRecord> => {
  const now = new Date().toISOString()
  const record: WorkspaceRecord = {
    id: crypto.randomUUID(),
    title: options?.title?.trim() || "Untitled",
    updatedAt: now,
    nodes: options?.nodes ?? [],
    edges: options?.edges ?? [],
    viewport: options?.viewport,
    starterTemplateId: options?.starterTemplateId,
    ownerKey: options?.ownerKey ?? getWorkspaceOwnerKey(),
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
    ownerKey: existing.ownerKey ?? getWorkspaceOwnerKey(),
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
  // Skip duplicate notifications — callers often `schedule` on every nodes/edges
  // reference change; re-notifying "dirty" each time can cascade into
  // maximum-update-depth when the listener is a React setState.
  let lastNotified: WorkspaceSaveState | null = null

  const notify = (state: WorkspaceSaveState) => {
    if (lastNotified === state) return
    lastNotified = state
    onSaveStateChange?.(state)
  }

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

    notify("saving")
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
        // A newer schedule() may have queued work while we were writing.
        if (!timer) notify("saved")
      })
      .catch(() => {
        notify("error")
      })
  }

  return {
    schedule(patch) {
      pending = { ...pending, ...patch }
      notify("dirty")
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
 * Seeds starter workspaces on first visit for this owner.
 */
export const ensureActiveWorkspace = async (): Promise<WorkspaceRecord> => {
  const ownerKey = getWorkspaceOwnerKey()
  const existing = await listWorkspaces()
  const preferredId = readActiveWorkspaceId()

  if (preferredId) {
    const preferred = await getWorkspace(preferredId)
    if (preferred && matchesOwner(preferred, ownerKey)) return preferred
  }

  if (existing.length > 0) {
    const first = await getWorkspace(existing[0].id)
    if (first) {
      writeActiveWorkspaceId(first.id)
      return first
    }
  }

  const seeded = await seedStarterWorkspaces(ownerKey)
  const first = seeded[0]!
  writeActiveWorkspaceId(first.id)
  return first
}
