/**
 * Formula factory — ToolLoopAgent that writes a frozen transform(input).
 */
import { ToolLoopAgent, stepCountIs } from "ai"
import { DEFAULT_FACTORY_MODEL } from "@/lib/integrations/models"
import { TRANSFORM_CONTRACT } from "@/lib/factory/transform-contract"
import {
  createTransformFactorySession,
  type TransformFactorySession,
  type TransformProgressFn,
} from "@/lib/factory/transform-session"
import { createTransformFactoryTools } from "@/lib/factory/transform-tools"

const TRANSFORM_FACTORY_INSTRUCTIONS = `
You are CompileFlow's Formula Factory agent.

Mission: turn a user's intent plus one wired sample into a tested, reusable JavaScript transform.
You are NOT the runtime — after freeze_transform, Play uses the script in a Web Worker with zero LLM calls.

Mandatory order:
1. get_sample — inspect the wired upstream value and the contract.
2. write_transform — implement transform(input) following the contract.
3. run_on_sample — iterate write_transform until the output matches the intent.
4. freeze_transform — only when run_on_sample succeeds and the output is correct.

${TRANSFORM_CONTRACT}

Be concise in tool args. Never invent network access. Prefer small, readable functions.
`.trim()

export type CreateTransformFactoryParams = {
  intent: string
  sample: unknown
  model?: string
  maxSteps?: number
  onProgress?: TransformProgressFn
}

export const createTransformFactoryAgent = (params: CreateTransformFactoryParams) => {
  const session = createTransformFactorySession({
    intent: params.intent,
    sample: params.sample,
    onProgress: params.onProgress,
  })
  const tools = createTransformFactoryTools(session)
  const model = params.model ?? DEFAULT_FACTORY_MODEL

  const agent = new ToolLoopAgent({
    model,
    instructions: TRANSFORM_FACTORY_INSTRUCTIONS,
    tools,
    stopWhen: stepCountIs(params.maxSteps ?? 20),
  })

  return { agent, session, tools }
}

export const transformCompilePrompt = (intent: string): string =>
  [
    "Write a reusable transform(input) for this intent:",
    intent.trim(),
    "",
    "Call get_sample first. Freeze only when run_on_sample succeeds and the output matches the intent.",
  ].join("\n")

export type { TransformFactorySession }
