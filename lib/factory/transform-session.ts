/**
 * Formula factory session — one compile of a `transform(input)` artefact.
 * Sample is the wired upstream canvas output, not a studied page.
 */
import type { TransformRunResult } from "@/lib/factory/transform-contract"

export type TransformProgressFn = (event: { step: string; detail?: string }) => void

export type TransformFactorySession = {
  intent: string
  sample: unknown
  source: string | null
  lastRun: TransformRunResult | null
  sampleRanOk: boolean
  frozen: boolean
  onProgress?: TransformProgressFn
}

export const createTransformFactorySession = (params: {
  intent: string
  sample: unknown
  onProgress?: TransformProgressFn
}): TransformFactorySession => ({
  intent: params.intent,
  sample: params.sample,
  source: null,
  lastRun: null,
  sampleRanOk: false,
  frozen: false,
  onProgress: params.onProgress,
})
