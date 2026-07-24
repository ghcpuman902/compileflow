"use client"

import * as React from "react"
import {
  ArrowLeft,
  Circle,
  Copy,
  Database,
  MessageSquare,
  LayoutGrid,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { AppBrand } from "@/components/brand/app-brand"
import { SponsorStrip } from "@/components/sponsors"
import {
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import {
  getCachedArtifact,
  getChatMessages,
  getChatSessions,
  getTrace,
  listCachedArtifacts,
  listTraces,
  type CachedArtifactDetail,
  type CachedArtifactMeta,
  type ChatSessionsResult,
  type TraceMeta,
} from "@/app/actions/sidebar"
import type { ChatMessage } from "@/lib/chat/local-chat-store"
import type { TraceEvent } from "@/lib/trace/trace"
import type { CacheNamespace } from "@/lib/cache/fs-cache"
import type { FlowNodeKind } from "@/lib/flow/canvas-types"
import {
  createWorkspace,
  deleteWorkspace,
  duplicateWorkspace,
  listWorkspaces,
  renameWorkspace,
  type WorkspaceMeta,
} from "@/lib/flow/workspace-store"
import { useWorkspaceCanvas } from "@/components/workflow/workspace-canvas-context"

const paletteItems: {
  id: string
  label: string
  hint: string
  kind?: FlowNodeKind
  engineKind?: string
  disabled?: boolean
}[] = [
  { id: "url", label: "Text", hint: "Add text / URL node", kind: "url" },
  {
    id: "common",
    label: "Transform",
    hint: "Add transform (text-input)",
    kind: "common",
    engineKind: "text-input",
  },
  { id: "llm", label: "LLM (Gemini)", hint: "Add LLM node", kind: "llm" },
  {
    id: "discover-factory",
    label: "Discover factory",
    hint: "Add discover factory",
    kind: "discover-factory",
  },
  {
    id: "spider",
    label: "Spider",
    hint: "Spawned by discover",
    disabled: true,
  },
  { id: "preview", label: "Preview", hint: "Add preview node", kind: "preview" },
]

const NS_LABELS: Record<Exclude<CacheNamespace, "traces">, string> = {
  raw: "Raw pages",
  inspect: "Inspections",
  tools: "Compiled tools",
  output: "Outputs",
}

const formatRelative = (iso?: string) => {
  if (!iso) return ""
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ""
  const delta = Date.now() - then
  const minutes = Math.floor(delta / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export const OutlinerPanel = () => {
  const {
    activeWorkspaceId,
    setActiveWorkspaceId,
    nodeCount,
    workspacesRevision,
    bumpWorkspacesRevision,
    requestAddNode,
    ready,
  } = useWorkspaceCanvas()

  const [activeTab, setActiveTab] = React.useState("build")
  const [workspaces, setWorkspaces] = React.useState<WorkspaceMeta[]>([])
  const [renamingId, setRenamingId] = React.useState<string | null>(null)
  const [renameValue, setRenameValue] = React.useState("")

  const [artifacts, setArtifacts] = React.useState<CachedArtifactMeta[] | null>(
    null,
  )
  const [artifactDetail, setArtifactDetail] =
    React.useState<CachedArtifactDetail | null>(null)
  const artifactsLoading = activeTab === "data" && artifacts === null

  const [chatData, setChatData] = React.useState<ChatSessionsResult | null>(null)
  const [selectedSessionId, setSelectedSessionId] = React.useState<string | null>(
    null,
  )
  const [sessionMessages, setSessionMessages] = React.useState<ChatMessage[]>([])
  const [traces, setTraces] = React.useState<TraceMeta[]>([])
  const [selectedTraceId, setSelectedTraceId] = React.useState<string | null>(null)
  const [traceEvents, setTraceEvents] = React.useState<TraceEvent[]>([])
  const [expandedEventIndex, setExpandedEventIndex] = React.useState<number | null>(
    null,
  )

  const refreshWorkspaces = React.useCallback(async () => {
    try {
      const list = await listWorkspaces()
      setWorkspaces(list)
    } catch {
      setWorkspaces([])
    }
  }, [])

  React.useEffect(() => {
    if (!ready) return
    let cancelled = false
    void (async () => {
      try {
        const list = await listWorkspaces()
        if (!cancelled) setWorkspaces(list)
      } catch {
        if (!cancelled) setWorkspaces([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [ready, workspacesRevision, activeWorkspaceId])

  React.useEffect(() => {
    if (activeTab === "data") {
      let cancelled = false
      void listCachedArtifacts()
        .then((list) => {
          if (!cancelled) setArtifacts(list)
        })
        .catch(() => {
          if (!cancelled) setArtifacts([])
        })
      return () => {
        cancelled = true
      }
    }
    if (activeTab === "chat") {
      void getChatSessions().then(setChatData)
      void listTraces().then(setTraces)
    }
  }, [activeTab])

  // Clear cached artifacts when leaving the data tab so the next visit reloads.
  const [artifactsTab, setArtifactsTab] = React.useState(activeTab)
  if (activeTab !== artifactsTab) {
    setArtifactsTab(activeTab)
    if (activeTab !== "data" && artifacts !== null) {
      setArtifacts(null)
    }
  }

  const handleCreateWorkspace = async () => {
    const created = await createWorkspace({ title: "Untitled" })
    bumpWorkspacesRevision()
    setActiveWorkspaceId(created.id)
    await refreshWorkspaces()
  }

  const handleSelectWorkspace = (id: string) => {
    if (id === activeWorkspaceId) return
    setActiveWorkspaceId(id)
  }

  const handleStartRename = (workspace: WorkspaceMeta) => {
    setRenamingId(workspace.id)
    setRenameValue(workspace.title)
  }

  const handleCommitRename = async () => {
    if (!renamingId) return
    await renameWorkspace(renamingId, renameValue)
    setRenamingId(null)
    bumpWorkspacesRevision()
    await refreshWorkspaces()
  }

  const handleDuplicateWorkspace = async (workspace: WorkspaceMeta) => {
    const created = await duplicateWorkspace(workspace.id)
    if (!created) return
    bumpWorkspacesRevision()
    setActiveWorkspaceId(created.id)
    await refreshWorkspaces()
  }

  const handleDeleteWorkspace = async (workspace: WorkspaceMeta) => {
    const isActive = workspace.id === activeWorkspaceId
    const count =
      isActive ? nodeCount : workspace.nodeCount
    if (
      count > 0 &&
      !window.confirm(
        `Delete “${workspace.title}” with ${count} node${count === 1 ? "" : "s"}?`,
      )
    ) {
      return
    }

    await deleteWorkspace(workspace.id)
    const remaining = await listWorkspaces()
    if (remaining.length === 0) {
      const created = await createWorkspace({ title: "Untitled" })
      setActiveWorkspaceId(created.id)
    } else if (isActive) {
      setActiveWorkspaceId(remaining[0].id)
    }
    bumpWorkspacesRevision()
    await refreshWorkspaces()
  }

  const handleOpenArtifact = async (artifact: CachedArtifactMeta) => {
    const detail = await getCachedArtifact(artifact.ns, artifact.filename)
    setArtifactDetail(detail)
  }

  const handleOpenSession = async (sessionId: string) => {
    setSelectedSessionId(sessionId)
    setSelectedTraceId(null)
    setTraceEvents([])
    const messages = await getChatMessages(sessionId)
    setSessionMessages(messages)
  }

  const handleOpenTrace = async (runId: string) => {
    setSelectedTraceId(runId)
    setSelectedSessionId(null)
    setSessionMessages([])
    setExpandedEventIndex(null)
    const events = await getTrace(runId)
    setTraceEvents(events)
  }

  const artifactsByNs = React.useMemo(() => {
    const groups: Partial<Record<CacheNamespace, CachedArtifactMeta[]>> = {}
    for (const artifact of artifacts ?? []) {
      const list = groups[artifact.ns] ?? []
      list.push(artifact)
      groups[artifact.ns] = list
    }
    return groups
  }, [artifacts])

  return (
    <>
      <SidebarHeader className="h-10 shrink-0 justify-center border-b border-sidebar-border px-3 py-0 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
        <AppBrand />
      </SidebarHeader>

      <SidebarContent className="flex h-full flex-col overflow-hidden">
        <Tabs
          defaultValue="build"
          onValueChange={setActiveTab}
          className="flex h-full w-full flex-1 flex-col gap-0"
        >
          <div className="shrink-0 border-b border-sidebar-border px-3 py-2 group-data-[collapsible=icon]:hidden">
            <TabsList className="grid h-8 w-full grid-cols-3">
              <TabsTrigger value="build" className="px-1 text-xs">
                <LayoutGrid className="mr-1 size-3" /> Build
              </TabsTrigger>
              <TabsTrigger value="data" className="px-1 text-xs">
                <Database className="mr-1 size-3" /> Data
              </TabsTrigger>
              <TabsTrigger value="chat" className="px-1 text-xs">
                <MessageSquare className="mr-1 size-3" /> Chat
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="build" className="m-0 flex-1 overflow-y-auto p-0">
            <SidebarGroup className="group-data-[collapsible=icon]:hidden">
              <SidebarGroupLabel className="flex items-center justify-between gap-1 pr-1">
                <span>Workspaces</span>
                <button
                  type="button"
                  onClick={() => void handleCreateWorkspace()}
                  className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium text-sidebar-foreground hover:bg-sidebar-accent"
                  aria-label="New workspace"
                >
                  <Plus className="size-3" />
                  New
                </button>
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {workspaces.length === 0 ? (
                    <p className="px-2 pb-2 text-xs text-muted-foreground">
                      No workspaces yet.
                    </p>
                  ) : (
                    workspaces.map((workspace) => {
                      const isActive = workspace.id === activeWorkspaceId
                      const displayCount = isActive
                        ? nodeCount
                        : workspace.nodeCount

                      return (
                        <SidebarMenuItem key={workspace.id}>
                          {renamingId === workspace.id ? (
                            <form
                              className="px-2 pb-1"
                              onSubmit={(event) => {
                                event.preventDefault()
                                void handleCommitRename()
                              }}
                            >
                              <input
                                autoFocus
                                value={renameValue}
                                onChange={(event) =>
                                  setRenameValue(event.target.value)
                                }
                                onBlur={() => void handleCommitRename()}
                                className="h-7 w-full rounded border border-border bg-background px-1.5 text-xs outline-none"
                                aria-label="Rename workspace"
                              />
                            </form>
                          ) : (
                            <div
                              className={cn(
                                "group/item flex items-center gap-0.5 rounded-md",
                                isActive && "bg-sidebar-accent",
                              )}
                            >
                              <SidebarMenuButton
                                isActive={isActive}
                                onClick={() => handleSelectWorkspace(workspace.id)}
                                className="flex-1"
                                tooltip={workspace.title}
                              >
                                <span className="truncate">{workspace.title}</span>
                                <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">
                                  {displayCount}
                                </span>
                              </SidebarMenuButton>
                              <button
                                type="button"
                                className="hidden size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-sidebar-accent hover:text-foreground group-hover/item:inline-flex"
                                aria-label={`Rename ${workspace.title}`}
                                onClick={() => handleStartRename(workspace)}
                              >
                                <Pencil className="size-3" />
                              </button>
                              <button
                                type="button"
                                className="hidden size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-sidebar-accent hover:text-foreground group-hover/item:inline-flex"
                                aria-label={`Duplicate ${workspace.title}`}
                                onClick={() => void handleDuplicateWorkspace(workspace)}
                              >
                                <Copy className="size-3" />
                              </button>
                              <button
                                type="button"
                                className="hidden size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-sidebar-accent hover:text-destructive group-hover/item:inline-flex"
                                aria-label={`Delete ${workspace.title}`}
                                onClick={() => void handleDeleteWorkspace(workspace)}
                              >
                                <Trash2 className="size-3" />
                              </button>
                            </div>
                          )}
                          {isActive ? (
                            <p className="px-3 pb-1 text-[10px] text-muted-foreground">
                              {formatRelative(workspace.updatedAt)}
                            </p>
                          ) : null}
                        </SidebarMenuItem>
                      )
                    })
                  )}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup>
              <SidebarGroupLabel>Node palette</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {paletteItems.map((item) => (
                    <SidebarMenuItem key={item.id}>
                      <SidebarMenuButton
                        tooltip={item.hint}
                        disabled={item.disabled}
                        onClick={() => {
                          if (item.disabled || !item.kind) return
                          requestAddNode({
                            kind: item.kind,
                            engineKind: item.engineKind,
                          })
                        }}
                      >
                        <Circle
                          className={cn(
                            "size-2 shrink-0 fill-current text-muted-foreground",
                            item.disabled && "opacity-40",
                          )}
                          aria-hidden
                        />
                        <span className={cn(item.disabled && "opacity-40")}>
                          {item.label}
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
                <p className="px-3 pb-2 text-[10px] text-muted-foreground">
                  {nodeCount === 0
                    ? "Canvas is empty — add a node to start"
                    : "Click to add at canvas center · Shift+A at cursor"}
                </p>
              </SidebarGroupContent>
            </SidebarGroup>
          </TabsContent>

          <TabsContent
            value="data"
            className="m-0 flex-1 overflow-y-auto p-0 group-data-[collapsible=icon]:hidden"
          >
            {artifactDetail ? (
              <SidebarGroup>
                <SidebarGroupLabel className="gap-1">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs hover:underline"
                    onClick={() => setArtifactDetail(null)}
                  >
                    <ArrowLeft className="size-3" />
                    Back
                  </button>
                </SidebarGroupLabel>
                <SidebarGroupContent>
                  <div className="flex flex-col gap-2 px-3 py-2">
                    <p className="truncate text-xs font-medium">{artifactDetail.label}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {artifactDetail.ns}/{artifactDetail.filename}
                      {artifactDetail.truncated ? " · truncated" : ""}
                    </p>
                    <pre className="max-h-[60vh] overflow-auto rounded border border-border bg-muted/40 p-2 font-mono text-[10px] leading-relaxed whitespace-pre-wrap break-all">
                      {artifactDetail.content}
                    </pre>
                  </div>
                </SidebarGroupContent>
              </SidebarGroup>
            ) : (
              <SidebarGroup>
                <SidebarGroupLabel>Cached data</SidebarGroupLabel>
                <SidebarGroupContent>
                  <div className="flex flex-col gap-3 px-3 py-2 text-xs">
                    {artifactsLoading ? (
                      <p className="text-muted-foreground">Loading…</p>
                    ) : (artifacts?.length ?? 0) === 0 ? (
                      <p className="text-muted-foreground">No cached data found.</p>
                    ) : (
                      (
                        Object.keys(NS_LABELS) as Array<
                          Exclude<CacheNamespace, "traces">
                        >
                      ).map((ns) => {
                        const items = artifactsByNs[ns]
                        if (!items?.length) return null
                        return (
                          <div key={ns} className="flex flex-col gap-1">
                            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                              {NS_LABELS[ns]}
                            </p>
                            {items.map((artifact) => (
                              <button
                                key={artifact.id}
                                type="button"
                                onClick={() => void handleOpenArtifact(artifact)}
                                className="rounded border border-border bg-muted/50 px-2 py-1.5 text-left hover:bg-muted"
                              >
                                <span className="line-clamp-2 break-all">
                                  {artifact.label}
                                </span>
                                <span className="mt-0.5 block text-[10px] text-muted-foreground">
                                  {formatRelative(artifact.updatedAt)}
                                </span>
                              </button>
                            ))}
                          </div>
                        )
                      })
                    )}
                  </div>
                </SidebarGroupContent>
              </SidebarGroup>
            )}
          </TabsContent>

          <TabsContent
            value="chat"
            className="m-0 flex-1 overflow-y-auto p-0 group-data-[collapsible=icon]:hidden"
          >
            {selectedSessionId ? (
              <SidebarGroup>
                <SidebarGroupLabel className="gap-1">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs hover:underline"
                    onClick={() => {
                      setSelectedSessionId(null)
                      setSessionMessages([])
                    }}
                  >
                    <ArrowLeft className="size-3" />
                    Sessions
                  </button>
                </SidebarGroupLabel>
                <SidebarGroupContent>
                  <div className="flex flex-col gap-2 px-3 py-2 text-xs">
                    {sessionMessages.length === 0 ? (
                      <p className="text-muted-foreground">No messages.</p>
                    ) : (
                      sessionMessages.map((message) => (
                        <div
                          key={message.message_id}
                          className="rounded border border-border bg-muted/50 px-2 py-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium capitalize">
                              {message.role}
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {formatRelative(message.created_at)}
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap wrap-break-word">
                            {message.content}
                          </p>
                          {message.metadata && message.metadata !== "{}" ? (
                            <pre className="mt-1 max-h-32 overflow-auto font-mono text-[10px] text-muted-foreground whitespace-pre-wrap break-all">
                              {message.metadata}
                            </pre>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>
                </SidebarGroupContent>
              </SidebarGroup>
            ) : selectedTraceId ? (
              <SidebarGroup>
                <SidebarGroupLabel className="gap-1">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs hover:underline"
                    onClick={() => {
                      setSelectedTraceId(null)
                      setTraceEvents([])
                      setExpandedEventIndex(null)
                    }}
                  >
                    <ArrowLeft className="size-3" />
                    Traces
                  </button>
                </SidebarGroupLabel>
                <SidebarGroupContent>
                  <div className="flex flex-col gap-2 px-3 py-2 text-xs">
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {selectedTraceId}
                    </p>
                    {traceEvents.length === 0 ? (
                      <p className="text-muted-foreground">No events.</p>
                    ) : (
                      traceEvents.map((event, index) => (
                        <button
                          key={`${event.ts}-${event.kind}-${index}`}
                          type="button"
                          onClick={() =>
                            setExpandedEventIndex((current) =>
                              current === index ? null : index,
                            )
                          }
                          className="rounded border border-border bg-muted/50 px-2 py-1.5 text-left hover:bg-muted"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">{event.kind}</span>
                            <span className="text-[10px] text-muted-foreground">
                              {event.phase}
                            </span>
                          </div>
                          <p className="text-[10px] text-muted-foreground">
                            {event.ts}
                          </p>
                          {expandedEventIndex === index && event.payload ? (
                            <pre className="mt-1 max-h-40 overflow-auto font-mono text-[10px] whitespace-pre-wrap break-all">
                              {JSON.stringify(event.payload, null, 2)}
                            </pre>
                          ) : null}
                        </button>
                      ))
                    )}
                  </div>
                </SidebarGroupContent>
              </SidebarGroup>
            ) : (
              <>
                <SidebarGroup>
                  <SidebarGroupLabel>Chat history</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <div className="flex flex-col gap-2 px-3 py-2 text-xs">
                      {!chatData ? (
                        <p className="text-muted-foreground">Loading sessions…</p>
                      ) : chatData.sessions.length === 0 ? (
                        <p className="text-muted-foreground">No chat history yet.</p>
                      ) : (
                        chatData.sessions.map((session) => (
                          <button
                            key={session.session_id}
                            type="button"
                            onClick={() => void handleOpenSession(session.session_id)}
                            className="flex flex-col gap-1 rounded border border-border bg-muted/50 px-2 py-1.5 text-left hover:bg-muted"
                          >
                            <span className="truncate font-semibold text-foreground">
                              {session.title || "Untitled Session"}
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {formatRelative(session.created_at) || session.created_at}
                            </span>
                          </button>
                        ))
                      )}

                      {chatData ? (
                        <p className="text-[10px] text-muted-foreground">
                          Persisted locally
                          {chatData.configured
                            ? chatData.error
                              ? " · ClickHouse unavailable (mirror)"
                              : " · mirrored to ClickHouse"
                            : " · ClickHouse not configured"}
                        </p>
                      ) : null}

                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch("/api/chat/demo", {
                            method: "POST",
                          })
                          if (res.ok) {
                            getChatSessions().then(setChatData)
                          }
                        }}
                        className="mt-1 rounded bg-primary px-2 py-1 font-medium text-primary-foreground hover:opacity-90"
                      >
                        + Generate Demo Session
                      </button>
                    </div>
                  </SidebarGroupContent>
                </SidebarGroup>

                <SidebarGroup>
                  <SidebarGroupLabel>Runs / traces</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <div className="flex flex-col gap-2 px-3 py-2 text-xs">
                      {traces.length === 0 ? (
                        <p className="text-muted-foreground">
                          No agent/sandbox traces yet.
                        </p>
                      ) : (
                        traces.map((trace) => (
                          <button
                            key={trace.runId}
                            type="button"
                            onClick={() => void handleOpenTrace(trace.runId)}
                            className="flex flex-col gap-0.5 rounded border border-border bg-muted/50 px-2 py-1.5 text-left hover:bg-muted"
                          >
                            <span className="truncate font-mono text-[11px]">
                              {trace.runId}
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {trace.eventCount ?? 0} events
                              {trace.updatedAt
                                ? ` · ${formatRelative(trace.updatedAt)}`
                                : ""}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </SidebarGroupContent>
                </SidebarGroup>
              </>
            )}
          </TabsContent>
        </Tabs>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        <p className="truncate px-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
          Discover factory spawns spiders · drag out to wire preview
        </p>
        <SponsorStrip variant="sidebar" />
      </SidebarFooter>
    </>
  )
}
