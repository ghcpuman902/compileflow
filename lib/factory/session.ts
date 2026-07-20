/**
 * Factory session state shared across ToolLoopAgent tool calls for one compile.
 */
import type { FactoryPlan, NodeRunInput } from "./node-contract"

export type StudiedPage = {
  url: string
  title?: string
  outline?: string
  snapshot?: string
  markdown?: string
  htmlSnippet?: string
  notes?: string
}

export type FactorySession = {
  runId: string
  urls: string[]
  extraContext?: string
  studied: Map<string, StudiedPage>
  plan: FactoryPlan | null
  /** Latest extractor source under iteration. */
  source: string | null
  lastTestSummary: string | null
  goldenPassed: boolean
  frozen: boolean
}

export const createFactorySession = (params: {
  runId: string
  urls: string[]
  extraContext?: string
}): FactorySession => ({
  runId: params.runId,
  urls: params.urls,
  extraContext: params.extraContext,
  studied: new Map(),
  plan: null,
  source: null,
  lastTestSummary: null,
  goldenPassed: false,
  frozen: false,
})

export const pageInputFromStudied = (page: StudiedPage): NodeRunInput => ({
  url: page.url,
  html: page.htmlSnippet,
  markdown: page.markdown ?? page.outline ?? page.snapshot,
})
