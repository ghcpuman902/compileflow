import { describe, expect, it } from "vitest"

import { executeTransformIsolated, stripCodeFences } from "@/lib/client-runtime/execute-transform"
import { createTransformFactoryTools } from "@/lib/factory/transform-tools"
import { createTransformFactorySession } from "@/lib/factory/transform-session"

const uppercaseSource = `
function transform(input) {
  if (typeof input !== "string") return String(input ?? "")
  return input.toUpperCase()
}
`

describe("executeTransformIsolated", () => {
  it("runs transform(input) and captures logs", async () => {
    const result = await executeTransformIsolated(
      `
function transform(input) {
  console.log("n", input.length)
  return input.trim()
}
`,
      "  hello  ",
    )
    expect(result.error).toBeUndefined()
    expect(result.output).toBe("hello")
    expect(result.logs).toEqual(["n 9"])
  })

  it("rejects network access", async () => {
    const result = await executeTransformIsolated(
      `function transform() { return fetch("https://example.com") }`,
      null,
    )
    expect(result.error).toMatch(/network disabled/)
  })

  it("times out a hanging async transform", async () => {
    const result = await executeTransformIsolated(
      `function transform() { return new Promise(() => {}) }`,
      null,
      50,
    )
    expect(result.error).toMatch(/timed out/)
  })

  it("accepts module.exports = transform", async () => {
    const result = await executeTransformIsolated(
      `module.exports = function transform(input) { return input + 1 }`,
      2,
    )
    expect(result.output).toBe(3)
  })
})

describe("stripCodeFences", () => {
  it("unwraps markdown fences", () => {
    expect(stripCodeFences("```js\nfunction transform(x) { return x }\n```")).toBe(
      "function transform(x) { return x }",
    )
  })
})

describe("createTransformFactoryTools", () => {
  it("writes, runs, and freezes a transform against the wired sample", async () => {
    const session = createTransformFactorySession({
      intent: "uppercase",
      sample: "hello",
    })
    const tools = createTransformFactoryTools(session)

    const sample = await tools.get_sample.execute!({}, {
      toolCallId: "t",
      messages: [],
    } as never)
    expect(sample).toMatchObject({ ok: true, intent: "uppercase" })

    await tools.write_transform.execute!(
      { source: uppercaseSource },
      { toolCallId: "t", messages: [] } as never,
    )
    expect(session.source).toContain("function transform")

    const run = await tools.run_on_sample.execute!({}, {
      toolCallId: "t",
      messages: [],
    } as never)
    expect(run).toMatchObject({ ok: true, outputPreview: "HELLO" })
    expect(session.sampleRanOk).toBe(true)

    const frozen = await tools.freeze_transform.execute!({}, {
      toolCallId: "t",
      messages: [],
    } as never)
    expect(frozen).toMatchObject({ ok: true })
    expect(session.frozen).toBe(true)
  })

  it("refuses to freeze before a successful sample run", async () => {
    const session = createTransformFactorySession({
      intent: "uppercase",
      sample: "hello",
    })
    const tools = createTransformFactoryTools(session)
    await tools.write_transform.execute!(
      { source: uppercaseSource },
      { toolCallId: "t", messages: [] } as never,
    )
    const frozen = await tools.freeze_transform.execute!({}, {
      toolCallId: "t",
      messages: [],
    } as never)
    expect(frozen).toMatchObject({ ok: false })
    expect(session.frozen).toBe(false)
  })
})
