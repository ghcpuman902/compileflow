"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Check, Search } from "lucide-react"

import type { NodeDefinition } from "@/lib/engine/nodes/registry"
import {
  getGroupedAddableEngineNodes,
  matchesEngineNodeQuery,
} from "@/lib/flow/engine-node-catalog"
import { cn } from "@/lib/utils"

type EngineNodePickerProps = {
  value?: string
  onSelect: (engineKind: string) => void
  /** Optional filter (e.g. only nodes with inputs). */
  filter?: (def: NodeDefinition) => boolean
  /** Restrict to these kinds (from connection candidates). */
  allowedKinds?: string[]
  className?: string
  autoFocus?: boolean
  compact?: boolean
}

export const EngineNodePicker = ({
  value,
  onSelect,
  filter,
  allowedKinds,
  className,
  autoFocus = true,
  compact = false,
}: EngineNodePickerProps) => {
  const [query, setQuery] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [indexResetKey, setIndexResetKey] = useState(
    () => `${query}::${allowedKinds?.join(",") ?? ""}`,
  )
  const nextIndexResetKey = `${query}::${allowedKinds?.join(",") ?? ""}`
  if (nextIndexResetKey !== indexResetKey) {
    setIndexResetKey(nextIndexResetKey)
    setActiveIndex(0)
  }

  const groups = useMemo(() => {
    const allowed = allowedKinds ? new Set(allowedKinds) : null
    return getGroupedAddableEngineNodes((def) => {
      if (allowed && !allowed.has(def.kind)) return false
      if (filter && !filter(def)) return false
      return matchesEngineNodeQuery(def, query)
    })
  }, [allowedKinds, filter, query])

  const flat = useMemo(
    () => groups.flatMap((group) => group.nodes),
    [groups],
  )

  useEffect(() => {
    if (!autoFocus) return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [autoFocus])

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-picker-index="${activeIndex}"]`,
    )
    el?.scrollIntoView({ block: "nearest" })
  }, [activeIndex])

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActiveIndex((i) => Math.min(i + 1, Math.max(flat.length - 1, 0)))
      return
    }
    if (event.key === "ArrowUp") {
      event.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
      return
    }
    if (event.key === "Enter") {
      event.preventDefault()
      const selected = flat[activeIndex]
      if (selected) onSelect(selected.kind)
    }
  }

  let runningIndex = 0

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-xl",
        compact ? "w-56" : "w-64",
        className,
      )}
      onKeyDown={handleKeyDown}
    >
      <div className="flex items-center gap-1.5 border-b border-border px-2 py-1.5">
        <Search
          className="size-3 shrink-0 text-muted-foreground"
          aria-hidden
        />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search nodes…"
          aria-label="Search transform nodes"
          className="nodrag nowheel h-6 w-full bg-transparent font-mono text-[10px] text-foreground outline-none placeholder:text-muted-foreground"
        />
      </div>

      <div
        ref={listRef}
        className="max-h-48 overflow-y-auto py-1"
        role="listbox"
        aria-label="Transform nodes"
      >
        {flat.length === 0 ? (
          <div className="px-3 py-4 text-center font-mono text-[10px] text-muted-foreground">
            No matching nodes
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.category} className="mb-0.5">
              <div className="px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                {group.label}
              </div>
              {group.nodes.map((node) => {
                const index = runningIndex++
                const selected = value === node.kind
                const active = index === activeIndex
                return (
                  <button
                    key={node.kind}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    data-picker-index={index}
                    title={node.description}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(event) => {
                      event.preventDefault()
                      event.stopPropagation()
                      onSelect(node.kind)
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 px-2.5 py-1 text-left transition-colors",
                      active
                        ? "bg-accent text-accent-foreground"
                        : "hover:bg-muted/60",
                    )}
                  >
                    <span
                      className="size-1.5 shrink-0 rounded-full"
                      style={{ background: node.color ?? "#94a3b8" }}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate font-mono text-[10px]">
                      {node.label}
                    </span>
                    {selected ? (
                      <Check className="size-3 shrink-0 text-foreground" />
                    ) : null}
                  </button>
                )
              })}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
