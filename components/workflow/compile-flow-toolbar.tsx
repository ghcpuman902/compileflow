"use client"

import { useRef, useState } from "react"
import {
  Check,
  Download,
  Keyboard,
  Loader2,
  Pencil,
  Plus,
  TriangleAlert,
  Upload,
} from "lucide-react"

import { ThemeToggle } from "@/components/workflow/theme-toggle"
import { SidebarTrigger } from "@/components/ui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useWorkspaceCanvas } from "@/components/workflow/workspace-canvas-context"
import type { WorkspaceSaveState } from "@/lib/flow/workspace-store"

type CompileFlowToolbarProps = {
  nodeCount: number
  saveState: WorkspaceSaveState
  onAddNode: () => void
  onExport: () => void
  onImportFile: (file: File) => void
  onOpenHelp: () => void
}

const SaveIndicator = ({ saveState }: { saveState: WorkspaceSaveState }) => {
  if (saveState === "idle") return null

  if (saveState === "error") {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex items-center gap-1 text-[10px] text-destructive">
            <TriangleAlert className="size-3" aria-hidden />
            Not saved
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          Browser storage is unavailable — changes will be lost on reload
        </TooltipContent>
      </Tooltip>
    )
  }

  if (saveState === "dirty" || saveState === "saving") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
        <Loader2 className="size-3 animate-spin" aria-hidden />
        Saving…
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
      <Check className="size-3" aria-hidden />
      Saved
    </span>
  )
}

const IconAction = ({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button
        type="button"
        onClick={onClick}
        className="inline-flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label={label}
      >
        {children}
      </button>
    </TooltipTrigger>
    <TooltipContent side="bottom">{label}</TooltipContent>
  </Tooltip>
)

export const CompileFlowToolbar = ({
  nodeCount,
  saveState,
  onAddNode,
  onExport,
  onImportFile,
  onOpenHelp,
}: CompileFlowToolbarProps) => {
  const { activeWorkspaceTitle, renameActiveWorkspace } = useWorkspaceCanvas()
  const [editing, setEditing] = useState(false)
  const [draftTitle, setDraftTitle] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleStartEditing = () => {
    setDraftTitle(activeWorkspaceTitle)
    setEditing(true)
  }

  const handleCommitTitle = () => {
    setEditing(false)
    const trimmed = draftTitle.trim()
    if (trimmed && trimmed !== activeWorkspaceTitle) {
      void renameActiveWorkspace(trimmed)
    }
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) onImportFile(file)
    event.target.value = ""
  }

  return (
    <header className="z-30 flex h-10 shrink-0 items-center justify-between border-b border-border bg-background px-3">
      <div className="flex min-w-0 items-center gap-3">
        <SidebarTrigger className="text-muted-foreground" />
        {editing ? (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              handleCommitTitle()
            }}
          >
            <input
              autoFocus
              value={draftTitle}
              onChange={(event) => setDraftTitle(event.target.value)}
              onBlur={handleCommitTitle}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setDraftTitle(activeWorkspaceTitle)
                  setEditing(false)
                }
              }}
              className="h-6 w-44 rounded border border-border bg-background px-1.5 text-sm outline-none focus:border-ring"
              aria-label="Workspace title"
            />
          </form>
        ) : (
          <div className="group flex min-w-0 items-center gap-1 rounded px-1 py-0.5 hover:bg-muted">
            <button
              type="button"
              onDoubleClick={handleStartEditing}
              className="min-w-0 truncate text-left text-sm font-medium text-foreground"
              aria-label="Double-click to rename workspace"
              title="Double-click to rename"
            >
              {activeWorkspaceTitle}
            </button>
            <button
              type="button"
              onClick={handleStartEditing}
              className="inline-flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100"
              aria-label="Rename workspace"
            >
              <Pencil className="size-3" aria-hidden />
            </button>
          </div>
        )}
        <SaveIndicator saveState={saveState} />
        <div className="hidden h-4 w-px bg-border sm:block" />
        <button
          type="button"
          onClick={onAddNode}
          className="group hidden items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground sm:flex"
          aria-label="Add node (Shift+A)"
        >
          <Plus className="size-3 transition-colors group-hover:text-primary" />
          Add node
          <span className="text-muted-foreground/70 group-hover:text-muted-foreground">
            Shift+A
          </span>
        </button>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden items-center gap-1 md:flex">
          <IconAction label="Export workspace" onClick={onExport}>
            <Download className="size-3.5" />
          </IconAction>
          <IconAction
            label="Import workspace"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="size-3.5" />
          </IconAction>
          <IconAction label="Keyboard shortcuts (?)" onClick={onOpenHelp}>
            <Keyboard className="size-3.5" />
          </IconAction>
          <ThemeToggle />
        </div>

        <div className="font-mono text-[10px] text-muted-foreground">
          {nodeCount} node{nodeCount === 1 ? "" : "s"}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden
      />
    </header>
  )
}
