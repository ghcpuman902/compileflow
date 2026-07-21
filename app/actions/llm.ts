"use server"

import { generateText, Output } from "ai"
import { DEFAULT_CHAT_MODEL } from "@/lib/integrations/models"
import {
  buildLlmSystemPrompt,
  buildLlmUserPrompt,
  type LlmOutputMethod,
  type LlmReasoningLevel,
} from "@/lib/flow/llm-request"

export type RunLlmParams = {
  prompt: string
  inputText: string
  modelType: string
  reasoningLevel: LlmReasoningLevel
  outputMethod: LlmOutputMethod
}

export async function runGeminiAction(params: RunLlmParams) {
  const { prompt, inputText, reasoningLevel, outputMethod } = params

  try {
    const { text } = await generateText({
      model: DEFAULT_CHAT_MODEL,
      system: buildLlmSystemPrompt({ prompt, reasoningLevel, outputMethod }),
      prompt: buildLlmUserPrompt(inputText),
      output: outputMethod === "json" ? Output.json() : Output.text(),
    })

    return { success: true, text }
  } catch (error) {
    console.error("AI Gateway error:", error)
    return { success: false, error: String(error) }
  }
}
