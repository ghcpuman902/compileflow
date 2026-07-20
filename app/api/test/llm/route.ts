import { NextResponse } from "next/server"

import { askLLM } from "@/lib/integrations/llm"
import { DEFAULT_CHAT_MODEL } from "@/lib/integrations/models"

const gatewayConfigured = () =>
  Boolean(
    process.env.AI_GATEWAY_API_KEY ||
      process.env.VERCEL_OIDC_TOKEN ||
      process.env.VERCEL
  )

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : ""

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 })
    }

    const text = await askLLM(prompt)

    return NextResponse.json({
      ok: true,
      envConfigured: gatewayConfigured(),
      text,
      model: DEFAULT_CHAT_MODEL,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error"
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
