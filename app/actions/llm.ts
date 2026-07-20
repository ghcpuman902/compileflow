"use server"

import { generateText } from "ai"
import { DEFAULT_CHAT_MODEL } from "@/lib/integrations/models"

export type RunLlmParams = {
  prompt: string
  inputText: string
  modelType: string
  reasoningLevel: "none" | "low" | "high"
  outputMethod: "text" | "json"
}

export async function runGeminiAction(params: RunLlmParams) {
  const { prompt, inputText, reasoningLevel, outputMethod } = params

  const systemPrompt = `You are a data processing node in a workflow.
${reasoningLevel !== "none" ? `You should think ${reasoningLevel}ly before answering.` : ""}
Your task is to process the user's input text according to the following instructions:
${prompt}`

  try {
    if (outputMethod === "json") {
      const { text } = await generateText({
        model: DEFAULT_CHAT_MODEL,
        system: systemPrompt + "\nRespond with valid JSON only.",
        prompt: `Input text to process:\n\n${inputText}`,
      })

      const cleanJson = text.replace(/^```json\n?/, "").replace(/\n?```$/, "")
      return { success: true, text: cleanJson }
    }

    const { text } = await generateText({
      model: DEFAULT_CHAT_MODEL,
      system: systemPrompt,
      prompt: `Input text to process:\n\n${inputText}`,
    })

    return { success: true, text }
  } catch (error) {
    console.error("AI Gateway error:", error)
    return { success: false, error: String(error) }
  }
}
