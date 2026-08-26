"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  AlignLeft,
  Bot,
  FunctionSquare,
  Sparkles,
  Table,
  Workflow,
  Search,
} from "lucide-react"

import type { FlowNodeKind } from "@/lib/flow/canvas-types"
import {
  listAddableCommonDefinitions,
  type ConnectionCandidate,
} from "@/lib/flow/connection-rules"
import {
  ENGINE_NODE_CATEGORY_LABELS,
  ENGINE_NODE_CATEGORY_ORDER,
  type EngineNodeCategoryId,
} from "@/lib/flow/engine-node-catalog"
import { cn } from "@/lib/utils"

const LEGACY_ADDABLE: {
  id: FlowNodeKind
  label: string
  description: string
  icon: React.ElementType
  color: string
  accent: string
}[] = [
  {
    id: "url",
    label: "Text",
    description: "Paste URLs or notes — one line per item",
    icon: AlignLeft,
    color: "text-sky-600 dark:text-sky-400",
    accent: "hover:bg-sky-50 dark:hover:bg-sky-950/40",
  },
  {
    id: "llm",
    label: "LLM (Gemini)",
    description: "Transform text using a prompt and Gemini",
    icon: Bot,
    color: "text-violet-600 dark:text-violet-400",
    accent: "hover:bg-violet-50 dark:hover:bg-violet-950/40",
  },
  {
    id: "discover-factory",
    label: "Discover",
    description: "Quick discovery factory — spawns a spider",
    icon: Sparkles,
    color: "text-violet-600 dark:text-violet-400",
    accent: "hover:bg-violet-50 dark:hover:bg-violet-950/40",
  },
  {
    id: "formula",
    label: "Formula",
    description: "AI writes transform(input) — Play in the browser",
    icon: FunctionSquare,
    color: "text-violet-600 dark:text-violet-400",
    accent: "hover:bg-violet-50 dark:hover:bg-violet-950/40",
  },
  {
    id: "preview",
    label: "Preview",
    description: "Universal viewer — auto, mini browser, page study, tables, JSON",
    icon: Table,
    color: "text-emerald-600 dark:text-emerald-400",
    accent: "hover:bg-emerald-50 dark:hover:bg-emerald-950/40",
  },
]

export type AddNodeSelection =
  | { kind: FlowNodeKind; engineKind?: undefined }
  | { kind: "common"; engineKind: string }

type AddNodeMenuProps = {
  x: number
  y: number
  /** Free add (Shift+A) — show legacy + all transforms. */
  allowedKinds?: FlowNodeKind[]
  /** Wire-release candidates with exact handles / engine kinds. */
  candidates?: ConnectionCandidate[]
  /** Desktop: focus search on open. Mobile: avoid summoning the software keyboard. */
  autofocusSearch?: boolean
  onSelect: (selection: AddNodeSelection) => void
  onClose: () => void
}

export const AddNodeMenu = ({
  x,
  y,
  allowedKinds,
  candidates,
  autofocusSearch = true,
  onSelect,
  onClose,
}: AddNodeMenuProps) => {
  const ref = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)
  const [indexResetKey, setIndexResetKey] = useState(
    () => `${query}::${allowedKinds?.join(",") ?? ""}::${candidates?.length ?? 0}`,
  )
  const nextIndexResetKey = `${query}::${allowedKinds?.join(",") ?? ""}::${candidates?.length ?? 0}`
  if (nextIndexResetKey !== indexResetKey) {
    setIndexResetKey(nextIndexResetKey)
    setActiveIndex(0)
  }

  useEffect(() => {
    const handler = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onClose()
      }
    }
    const timer = setTimeout(
      () => window.addEventListener("pointerdown", handler),
      0,
    )
    return () => {
      clearTimeout(timer)
      window.removeEventListener("pointerdown", handler)
    }
  }, [onClose])

  useEffect(() => {
    if (!autofocusSearch) return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [autofocusSearch])

  const isConnectMode = Boolean(candidates)

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()

    if (candidates) {
      const legacy = candidates.filter((c) => c.canvasKind !== "common")
      const common = candidates.filter((c) => c.canvasKind === "common")

      type Row =
        | { type: "header"; id: string; label: string }
        | {
            type: "item"
            id: string
            label: string
            description?: string
            color?: string
            icon?: React.ElementType
            selection: AddNodeSelection
          }

      const out: Row[] = []

      const match = (label: string, description?: string) =>
        !q ||
        label.toLowerCase().includes(q) ||
        (description?.toLowerCase().includes(q) ?? false)

      if (legacy.some((c) => match(c.label, c.description))) {
        out.push({ type: "header", id: "hdr-app", label: "App" })
        for (const c of legacy) {
          if (!match(c.label, c.description)) continue
          const meta = LEGACY_ADDABLE.find((l) => l.id === c.canvasKind)
          out.push({
            type: "item",
            id: c.id,
            label: c.label,
            description: c.description,
            icon: meta?.icon ?? Workflow,
            color: meta?.color,
            selection: { kind: c.canvasKind },
          })
        }
      }

      const byCat = new Map<string, ConnectionCandidate[]>()
      for (const c of common) {
        if (!match(c.label, c.description)) continue
        const cat = c.category ?? "util"
        const list = byCat.get(cat) ?? []
        list.push(c)
        byCat.set(cat, list)
      }

      for (const cat of ENGINE_NODE_CATEGORY_ORDER) {
        const list = byCat.get(cat)
        if (!list?.length) continue
        out.push({
          type: "header",
          id: `hdr-${cat}`,
          label: ENGINE_NODE_CATEGORY_LABELS[cat as EngineNodeCategoryId],
        })
        for (const c of list) {
          out.push({
            type: "item",
            id: c.id,
            label: c.label,
            description: c.description,
            color: undefined,
            icon: Workflow,
            selection: {
              kind: "common",
              engineKind: c.engineKind!,
            },
          })
        }
      }

      return out
    }

    // Free add mode
    type Row =
      | { type: "header"; id: string; label: string }
      | {
          type: "item"
          id: string
          label: string
          description?: string
          color?: string
          icon?: React.ElementType
          selection: AddNodeSelection
        }

    const out: Row[] = []
    const allowedKindSet = allowedKinds ? new Set(allowedKinds) : null
    const legacyVisible = LEGACY_ADDABLE.filter((node) =>
      allowedKindSet ? allowedKindSet.has(node.id) : true,
    ).filter(
      (node) =>
        !q ||
        node.label.toLowerCase().includes(q) ||
        node.description.toLowerCase().includes(q),
    )

    if (legacyVisible.length > 0) {
      out.push({ type: "header", id: "hdr-app", label: "App" })
      for (const node of legacyVisible) {
        out.push({
          type: "item",
          id: node.id,
          label: node.label,
          description: node.description,
          icon: node.icon,
          color: node.color,
          selection: { kind: node.id },
        })
      }
    }

    // Always offer transforms in free-add (unless filtered out)
    if (!allowedKinds || allowedKinds.includes("common")) {
      const defs = listAddableCommonDefinitions().filter(
        (d) =>
          !q ||
          d.label.toLowerCase().includes(q) ||
          d.kind.toLowerCase().includes(q) ||
          (d.description?.toLowerCase().includes(q) ?? false),
      )
      const byCat = new Map<string, typeof defs>()
      for (const d of defs) {
        const cat = d.category ?? "util"
        const list = byCat.get(cat) ?? []
        list.push(d)
        byCat.set(cat, list)
      }
      for (const cat of ENGINE_NODE_CATEGORY_ORDER) {
        const list = byCat.get(cat)
        if (!list?.length) continue
        out.push({
          type: "header",
          id: `hdr-${cat}`,
          label: ENGINE_NODE_CATEGORY_LABELS[cat as EngineNodeCategoryId],
        })
        for (const d of list) {
          out.push({
            type: "item",
            id: `common:${d.kind}`,
            label: d.label,
            description: d.description,
            icon: Workflow,
            selection: { kind: "common", engineKind: d.kind },
          })
        }
      }
    }

    return out
  }, [allowedKinds, candidates, query])

  const items = rows.filter((r) => r.type === "item")

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActiveIndex((i) => Math.min(i + 1, Math.max(items.length - 1, 0)))
      return
    }
    if (event.key === "ArrowUp") {
      event.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
      return
    }
    if (event.key === "Enter") {
      event.preventDefault()
      const selected = items[activeIndex]
      if (selected && selected.type === "item") onSelect(selected.selection)
    }
  }

  const menuWidth = 280
  const menuHeight = Math.min(360, 88 + Math.min(items.length, 12) * 36)
  const cursorOffset = 12
  const viewportWidth =
    typeof window === "undefined" ? menuWidth + x + 16 : window.innerWidth
  const viewportHeight =
    typeof window === "undefined" ? menuHeight + y + 16 : window.innerHeight
  const left = Math.min(x + cursorOffset, viewportWidth - menuWidth - 8)
  const top = Math.min(y + cursorOffset, viewportHeight - menuHeight - 8)

  let itemCounter = -1

  return (
    <div
      ref={ref}
      className="fixed z-50 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-2xl"
      style={{ left, top, width: menuWidth }}
      onKeyDown={handleKeyDown}
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          {isConnectMode ? "Add & Connect" : "Add Node"}
        </span>
        <span className="font-mono text-[9px] text-muted-foreground/70">
          {isConnectMode ? "release wire" : "click canvas"}
        </span>
      </div>

      <div className="flex items-center gap-1.5 border-b border-border px-2.5 py-1.5">
        <Search className="size-3 text-muted-foreground" aria-hidden />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search…"
          aria-label="Search nodes"
          className="h-6 w-full bg-transparent font-mono text-[10px] outline-none placeholder:text-muted-foreground"
        />
      </div>

      <div className="max-h-64 overflow-y-auto py-1">
        {items.length === 0 ? (
          <div className="px-3 py-4 text-center font-mono text-[10px] text-muted-foreground">
            No matching nodes
          </div>
        ) : (
          rows.map((row) => {
            if (row.type === "header") {
              return (
                <div
                  key={row.id}
                  className="px-3 py-1 font-mono text-[9px] uppercase tracking-wider text-muted-foreground"
                >
                  {row.label}
                </div>
              )
            }
            itemCounter += 1
            const index = itemCounter
            const Icon = row.icon ?? Workflow
            const active = index === activeIndex
            return (
              <button
                key={row.id}
                type="button"
                onPointerEnter={() => setActiveIndex(index)}
                onPointerDown={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  onSelect(row.selection)
                }}
                className={cn(
                  "group flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors",
                  active ? "bg-accent" : "hover:bg-muted/50",
                )}
              >
                <Icon
                  className={cn(
                    "size-3.5 shrink-0",
                    row.color ?? "text-emerald-600 dark:text-emerald-400",
                  )}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[11px] text-foreground">
                    {row.label}
                  </div>
                  {row.description ? (
                    <div className="truncate text-[9px] text-muted-foreground">
                      {row.description}
                    </div>
                  ) : null}
                </div>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
