/**
 * Node Factory agent — AI SDK ToolLoopAgent that produces frozen TS nodes.
 *
 * This is the Stage 2 target architecture (not Eve). Cursor/Gemini remain
 * fallbacks via CODEGEN_BACKEND until /api/build switches over.
 */
import { ToolLoopAgent, stepCountIs } from "ai"
import { DEFAULT_FACTORY_MODEL } from "@/lib/integrations/models"
import { NODE_RUN_CONTRACT } from "./node-contract"
import { createFactorySession, type FactorySession } from "./session"
import { createFactoryTools } from "./tools"

const FACTORY_INSTRUCTIONS = `
You are CompileFlow's Node Factory agent.

Mission: turn one or more public URLs into a tested, sandboxed, reusable TypeScript extractor node.
You are NOT the runtime — after freeze_node, future runs use the script with zero LLM calls.

Mandatory order:
1. list_urls — see inputs and the node contract.
2. study_page on a small golden sample (study BEFORE writing code). Use deep snapshots when structure is unclear.
3. set_plan — entity label, golden vs holdout URLs, explicit test criteria per page.
4. write_extractor — implement run(input) following the contract.
5. run_extractor_tests — iterate write_extractor until golden criteria pass.
6. judge_holdout — if holdouts exist, run and decide if results still match; repair if not.
7. freeze_node — only when golden tests pass.

${NODE_RUN_CONTRACT}

Be concise in tool args. Prefer resilient extraction. Never invent network access inside the extractor.
`.trim()

export type CreateNodeFactoryParams = {
  runId: string
  urls: string[]
  extraContext?: string
  /** AI Gateway / provider model id, e.g. "google/gemini-2.5-flash" */
  model?: string
  maxSteps?: number
}

export const createNodeFactoryAgent = (params: CreateNodeFactoryParams) => {
  const session = createFactorySession({
    runId: params.runId,
    urls: params.urls,
    extraContext: params.extraContext,
  })
  const tools = createFactoryTools(session)
  const model = params.model ?? DEFAULT_FACTORY_MODEL

  const agent = new ToolLoopAgent({
    model,
    instructions: FACTORY_INSTRUCTIONS,
    tools,
    stopWhen: stepCountIs(params.maxSteps ?? 40),
  })

  return { agent, session, tools }
}

export type { FactorySession }

/** Prompt used to kick a factory compile job. */
export const factoryCompilePrompt = (params: {
  urls: string[]
  extraContext?: string
}): string => {
  const lines = [
    "Compile a reusable extractor node from these URLs:",
    ...params.urls.map((u) => `- ${u}`),
  ]
  if (params.extraContext?.trim()) {
    lines.push("", "Extra user context:", params.extraContext.trim())
  }
  lines.push(
    "",
    "Follow the mandatory tool order. Study pages before writing code. Freeze when golden tests pass."
  )
  return lines.join("\n")
}
