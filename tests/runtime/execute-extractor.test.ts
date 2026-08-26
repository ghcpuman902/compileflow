import { afterEach, describe, expect, it } from "vitest"

import { getExecutionBackend } from "@/lib/runtime/backends"
import { listCapabilities } from "@/lib/runtime/capabilities"
import { runExtractor } from "@/lib/runtime/execute-extractor"

const saved = { ...process.env }

afterEach(() => {
  for (const key of [
    "EXECUTION_BACKEND",
    "VERCEL",
    "VERCEL_ENV",
    "VERCEL_OIDC_TOKEN",
    "VERCEL_TOKEN",
    "VERCEL_TEAM_ID",
    "VERCEL_PROJECT_ID",
  ]) {
    if (saved[key] === undefined) delete process.env[key]
    else process.env[key] = saved[key]
  }
})

const SIMPLE = `function run(input) { return [{ n: (input.html || "").length }]; }`
const INPUT = { html: "<p>hi</p>", markdown: "hi" }

describe("execution backend routing", () => {
  it("defaults to run", () => {
    delete process.env.EXECUTION_BACKEND
    expect(getExecutionBackend()).toBe("run")
  })

  it("honours explicit local and sandbox", () => {
    process.env.EXECUTION_BACKEND = "local"
    expect(getExecutionBackend()).toBe("local")
    process.env.EXECUTION_BACKEND = "sandbox"
    expect(getExecutionBackend()).toBe("sandbox")
  })

  it("routes run to QuickJS", async () => {
    process.env.EXECUTION_BACKEND = "run"
    const result = await runExtractor(SIMPLE, INPUT)
    expect(result.error).toBeUndefined()
    expect(result.output).toEqual([{ n: 9 }])
  })

  it("routes local to Node vm", async () => {
    process.env.EXECUTION_BACKEND = "local"
    const result = await runExtractor(SIMPLE, INPUT)
    expect(result.error).toBeUndefined()
    expect(result.output).toEqual([{ n: 9 }])
  })

  it("returns a credential error for sandbox without creds", async () => {
    process.env.EXECUTION_BACKEND = "sandbox"
    delete process.env.VERCEL
    delete process.env.VERCEL_ENV
    delete process.env.VERCEL_OIDC_TOKEN
    delete process.env.VERCEL_TOKEN
    delete process.env.VERCEL_TEAM_ID
    delete process.env.VERCEL_PROJECT_ID

    const result = await runExtractor(SIMPLE, INPUT)
    expect(result.output).toBeUndefined()
    expect(result.error).toMatch(/Sandbox credentials are missing/)
  })

  it("advertises extractor.run-sdk when backend is run", () => {
    process.env.EXECUTION_BACKEND = "run"
    const cap = listCapabilities().find((c) => c.id === "extractor.run-sdk")
    expect(cap?.available).toBe(true)
    expect(listCapabilities().find((c) => c.id === "extractor.local-vm")?.available).toBe(
      false
    )
  })
})
