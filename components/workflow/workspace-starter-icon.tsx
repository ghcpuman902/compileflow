"use client"

import { cn } from "@/lib/utils"
import type { FlowPresetId } from "@/lib/flow/flow-presets"
import { getStarterTemplateUi } from "@/lib/flow/starter-templates"

type WorkspaceStarterIconProps = {
  templateId?: FlowPresetId
  className?: string
}

export const WorkspaceStarterIcon = ({
  templateId,
  className,
}: WorkspaceStarterIconProps) => {
  const ui = getStarterTemplateUi(templateId)
  if (!ui) return null

  const Icon = ui.icon

  return (
    <span
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center rounded-md bg-linear-to-br text-white shadow-sm",
        ui.gradient,
        className,
      )}
      aria-hidden
    >
      <Icon className="size-3" strokeWidth={2.25} />
    </span>
  )
}
