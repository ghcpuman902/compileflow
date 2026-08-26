"use client"

import { useSidebar } from "@/components/ui/sidebar"
import { useWorkspaceCanvas } from "@/components/workflow/workspace-canvas-context"
import { cn } from "@/lib/utils"

/** Footer controls to show/hide the left outliner and right inspect panels. */
export const WorkspacePanelToggles = () => {
  const { toggleSidebar, isMobile, openMobile, state } = useSidebar()
  const { inspectPanel } = useWorkspaceCanvas()

  const leftOpen = isMobile ? openMobile : state === "expanded"
  const inspectDisabled = !inspectPanel.isOpen && !inspectPanel.canOpen

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        onClick={toggleSidebar}
        className={cn(
          "rounded px-1.5 py-0.5 font-mono transition-colors",
          "hover:bg-muted hover:text-foreground",
          "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          leftOpen ? "text-foreground" : "text-muted-foreground",
        )}
        aria-label={leftOpen ? "Hide left sidebar" : "Show left sidebar"}
        aria-pressed={leftOpen}
      >
        Sidebar
        {!isMobile ? (
          <>
            {" "}
            <kbd className="rounded border border-border px-1 font-mono text-[9px]">
              ⌘B
            </kbd>
          </>
        ) : null}
      </button>
      <span className="text-border" aria-hidden>
        ·
      </span>
      <button
        type="button"
        onClick={inspectPanel.toggle}
        disabled={inspectDisabled}
        className={cn(
          "rounded px-1.5 py-0.5 font-mono transition-colors",
          "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          inspectDisabled
            ? "cursor-not-allowed opacity-40"
            : "hover:bg-muted hover:text-foreground",
          inspectPanel.isOpen ? "text-foreground" : "text-muted-foreground",
        )}
        aria-label={
          inspectPanel.isOpen ? "Hide inspect panel" : "Show inspect panel"
        }
        aria-pressed={inspectPanel.isOpen}
        title={
          inspectDisabled
            ? "Open Inspect on a spider or formula node first"
            : inspectPanel.isOpen
              ? "Hide inspect panel"
              : "Show inspect panel"
        }
      >
        Inspect
      </button>
    </div>
  )
}
