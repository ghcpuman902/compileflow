import {
  AlignLeft,
  Bot,
  Sparkles,
  Wand2,
  type LucideIcon,
} from "lucide-react"

import type { FlowPresetId } from "@/lib/flow/flow-presets"

export type StarterTemplateUi = {
  icon: LucideIcon
  /** Tailwind gradient stops, e.g. `from-sky-500 to-cyan-400` */
  gradient: string
}

/** Visual identity for seeded starter workspaces in the sidebar. */
export const STARTER_TEMPLATE_UI: Record<FlowPresetId, StarterTemplateUi> = {
  "text-preview": {
    icon: AlignLeft,
    gradient: "from-sky-500 to-cyan-400",
  },
  "ask-llm": {
    icon: Bot,
    gradient: "from-violet-500 to-purple-400",
  },
  discover: {
    icon: Sparkles,
    gradient: "from-fuchsia-500 to-violet-400",
  },
  "clean-text": {
    icon: Wand2,
    gradient: "from-emerald-500 to-teal-400",
  },
}

export const getStarterTemplateUi = (
  templateId?: FlowPresetId,
): StarterTemplateUi | null => {
  if (!templateId) return null
  return STARTER_TEMPLATE_UI[templateId] ?? null
}

/** Stable ids so starter workspaces can be synced after login. */
export const STARTER_WORKSPACE_IDS: Record<FlowPresetId, string> = {
  "text-preview": "starter-text-preview",
  "ask-llm": "starter-ask-llm",
  discover: "starter-discover",
  "clean-text": "starter-clean-text",
}
