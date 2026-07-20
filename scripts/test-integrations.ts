import * as dotenv from "dotenv"
dotenv.config({ path: ".env.local" })

import { quickRead } from "../lib/discovery/agent-browser"
import { testClickHouseConnection } from "../lib/integrations/clickhouse"
import { askLLM } from "../lib/integrations/llm"
import { publishCitedMd } from "../lib/integrations/publish"

async function runTests() {
  console.log("=== Testing Integrations ===\n")

  console.log("1. Testing agent-browser quick read…")
  try {
    const read = await quickRead("https://example.com")
    console.log(
      `✅ Page study successful: title="${read.title ?? "—"}", ${(read.markdown ?? "").length} chars markdown.`
    )
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    console.log(`❌ Page study failed: ${message}`)
  }
  console.log("")

  console.log("2. Testing ClickHouse…")
  try {
    const ok = await testClickHouseConnection()
    if (ok) {
      console.log("✅ ClickHouse connection successful.")
    } else {
      console.log("❌ ClickHouse connection failed.")
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    console.log(`❌ ClickHouse error: ${message}`)
  }
  console.log("")

  console.log("3. Testing LLM (AI Gateway)…")
  try {
    const response = await askLLM("Say hello in exactly 3 words.")
    console.log(`✅ LLM response: "${response.trim()}"`)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    console.log(`❌ LLM test failed: ${message}`)
  }
  console.log("")

  console.log("4. Testing Publishing (cited.md)…")
  try {
    const mockEvents = [
      {
        title: "Agentic Hackathon 2026",
        url: "https://example.com/hackathon",
        date: "2026-07-01",
        location: "London",
        registrationStatus: "Open",
      },
    ]
    const path = await publishCitedMd(mockEvents, "output/test-cited.md")
    console.log(`✅ Published dummy output to: ${path}`)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    console.log(`❌ Publishing failed: ${message}`)
  }

  console.log("\n=== Done ===")
}

runTests().catch(console.error)
