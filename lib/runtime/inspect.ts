/**
 * Inspect / browse facade — delegates to factory browser (local or Sandbox).
 */
import { studyPage } from "@/lib/factory/browser"
import type { StudyPageResult } from "@/lib/factory/browser"

export type { StudyPageResult }

export const inspectStudyPage = studyPage
