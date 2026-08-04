"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type ShortcutHelpDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

type ShortcutEntry = {
  keys: string[]
  description: string
}

const SHORTCUT_SECTIONS: { title: string; entries: ShortcutEntry[] }[] = [
  {
    title: "Canvas",
    entries: [
      { keys: ["Shift", "A"], description: "Add node at cursor" },
      { keys: ["F"], description: "Fit entire graph" },
      { keys: ["."], description: "Focus selected nodes" },
      { keys: ["X"], description: "Delete selection (also Backspace / Delete)" },
      { keys: ["Right click"], description: "Open add-node menu" },
    ],
  },
  {
    title: "Editing",
    entries: [
      { keys: ["⌘", "Z"], description: "Undo" },
      { keys: ["⌘", "⇧", "Z"], description: "Redo" },
      { keys: ["⌘", "C"], description: "Copy selected nodes" },
      { keys: ["⌘", "V"], description: "Paste at cursor" },
      { keys: ["⌘", "D"], description: "Duplicate selection" },
    ],
  },
  {
    title: "Workspace",
    entries: [
      { keys: ["⌘", "B"], description: "Toggle left sidebar" },
      { keys: ["?"], description: "Show this help" },
    ],
  },
]

const KeyCap = ({ label }: { label: string }) => (
  <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
    {label}
  </kbd>
)

export const ShortcutHelpDialog = ({
  open,
  onOpenChange,
}: ShortcutHelpDialogProps) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            On Windows and Linux use Ctrl instead of ⌘.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {SHORTCUT_SECTIONS.map((section) => (
            <div key={section.title} className="flex flex-col gap-1.5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {section.title}
              </p>
              <div className="flex flex-col gap-1">
                {section.entries.map((entry) => (
                  <div
                    key={entry.description}
                    className="flex items-center justify-between gap-4 text-sm"
                  >
                    <span className="text-foreground">{entry.description}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {entry.keys.map((key) => (
                        <KeyCap key={key} label={key} />
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
