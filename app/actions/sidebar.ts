"use server"

import { executeQuery, isClickHouseConfigured } from "@/lib/integrations/clickhouse"
import { promises as fs } from "fs"
import path from "path"
import { cacheRoot, type CacheNamespace } from "@/lib/cache/fs-cache"
import {
  getLocalMessages,
  listLocalSessions,
  type ChatMessage,
  type ChatSession,
} from "@/lib/chat/local-chat-store"
import { readTrace, type TraceEvent } from "@/lib/trace/trace"

const ARTIFACT_NAMESPACES: CacheNamespace[] = [
  "raw",
  "inspect",
  "tools",
  "output",
  "traces",
]

export type CachedArtifactMeta = {
  id: string
  ns: CacheNamespace
  filename: string
  label: string
  updatedAt?: string
  size?: number
}

export type CachedArtifactDetail = {
  id: string
  ns: CacheNamespace
  filename: string
  label: string
  content: string
  truncated: boolean
}

const MAX_INSPECT_CHARS = 80_000

const labelFromPayload = (ns: CacheNamespace, parsed: unknown, filename: string): string => {
  if (!parsed || typeof parsed !== "object") return filename
  const record = parsed as Record<string, unknown>

  if (typeof record.url === "string" && record.url) return record.url
  if (typeof record.id === "string" && record.id) return record.id
  if (typeof record.runId === "string" && record.runId) return record.runId
  if (ns === "tools" && typeof record.family === "string") {
    return `${record.family}${typeof record.version === "number" ? ` v${record.version}` : ""}`
  }
  if (Array.isArray(record.suggestions) && record.suggestions.length > 0) {
    const first = record.suggestions[0] as { label?: string }
    if (first?.label) return `Discovery · ${first.label}`
  }

  return filename.replace(/\.json$/, "")
}

export async function listCachedArtifacts(): Promise<CachedArtifactMeta[]> {
  const root = cacheRoot()
  const results: CachedArtifactMeta[] = []

  await Promise.all(
    ARTIFACT_NAMESPACES.filter((ns) => ns !== "traces").map(async (ns) => {
      const dir = path.join(root, ns)
      let files: string[] = []
      try {
        files = await fs.readdir(dir)
      } catch {
        return
      }

      await Promise.all(
        files
          .filter((filename) => filename.endsWith(".json"))
          .map(async (filename) => {
            const filePath = path.join(dir, filename)
            try {
              const [stat, raw] = await Promise.all([
                fs.stat(filePath),
                fs.readFile(filePath, "utf-8"),
              ])
              let label = filename
              try {
                label = labelFromPayload(ns, JSON.parse(raw), filename)
              } catch {
                // keep filename
              }
              results.push({
                id: `${ns}/${filename}`,
                ns,
                filename,
                label,
                updatedAt: stat.mtime.toISOString(),
                size: stat.size,
              })
            } catch {
              // skip unreadable
            }
          }),
      )
    }),
  )

  return results.sort((a, b) =>
    (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
  )
}

/** @deprecated use listCachedArtifacts */
export async function getCachedRawPages() {
  const artifacts = await listCachedArtifacts()
  return artifacts
    .filter((item) => item.ns === "raw")
    .map((item) => ({ filename: item.filename }))
}

export async function getCachedArtifact(
  ns: CacheNamespace,
  filename: string,
): Promise<CachedArtifactDetail | null> {
  if (!ARTIFACT_NAMESPACES.includes(ns) || ns === "traces") return null
  if (filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
    return null
  }

  const filePath = path.join(cacheRoot(), ns, filename)
  try {
    const raw = await fs.readFile(filePath, "utf-8")
    let label = filename
    try {
      label = labelFromPayload(ns, JSON.parse(raw), filename)
    } catch {
      // keep filename
    }

    const truncated = raw.length > MAX_INSPECT_CHARS
    return {
      id: `${ns}/${filename}`,
      ns,
      filename,
      label,
      content: truncated ? `${raw.slice(0, MAX_INSPECT_CHARS)}\n…[truncated]` : raw,
      truncated,
    }
  } catch {
    return null
  }
}

export type ChatSessionsResult = {
  configured: boolean
  source: "local" | "clickhouse" | "merged"
  sessions: ChatSession[]
  error?: string
}

export async function getChatSessions(): Promise<ChatSessionsResult> {
  const localSessions = await listLocalSessions()
  const configured = isClickHouseConfigured()

  if (!configured) {
    return { configured: false, source: "local", sessions: localSessions }
  }

  try {
    const remote = (await executeQuery(`
      SELECT session_id, title, status, created_at, updated_at
      FROM chat_sessions
      ORDER BY created_at DESC
      LIMIT 20
    `)) as ChatSession[]

    const byId = new Map<string, ChatSession>()
    for (const session of remote) byId.set(session.session_id, session)
    for (const session of localSessions) byId.set(session.session_id, session)

    const sessions = [...byId.values()].sort((a, b) =>
      b.created_at.localeCompare(a.created_at),
    )

    return { configured: true, source: "merged", sessions }
  } catch (err) {
    return {
      configured: true,
      source: "local",
      sessions: localSessions,
      error: String(err),
    }
  }
}

export async function getChatMessages(sessionId: string): Promise<ChatMessage[]> {
  if (!sessionId) return []
  return getLocalMessages(sessionId)
}

export type TraceMeta = {
  runId: string
  updatedAt?: string
  eventCount?: number
}

export async function listTraces(): Promise<TraceMeta[]> {
  const dir = path.join(cacheRoot(), "traces")
  let files: string[] = []
  try {
    files = await fs.readdir(dir)
  } catch {
    return []
  }

  const traces = await Promise.all(
    files
      .filter((filename) => filename.endsWith(".jsonl"))
      .map(async (filename) => {
        const runId = filename.replace(/\.jsonl$/, "")
        const filePath = path.join(dir, filename)
        try {
          const [stat, raw] = await Promise.all([
            fs.stat(filePath),
            fs.readFile(filePath, "utf-8"),
          ])
          const eventCount = raw.split("\n").filter(Boolean).length
          return {
            runId,
            updatedAt: stat.mtime.toISOString(),
            eventCount,
          } satisfies TraceMeta
        } catch {
          return { runId } satisfies TraceMeta
        }
      }),
  )

  return traces.sort((a, b) =>
    (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
  )
}

export async function getTrace(runId: string): Promise<TraceEvent[]> {
  if (!runId || runId.includes("..") || runId.includes("/") || runId.includes("\\")) {
    return []
  }
  return readTrace(runId)
}
