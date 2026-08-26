import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { runInQuickJs, wrapExtractorForRun } from "@/lib/runtime/execute-run"

const PAGE = { html: "<article><h1>Ada</h1></article>", markdown: "# Ada" }

beforeEach(() => {
  process.env.EXECUTION_BACKEND = "run"
})

afterEach(() => {
  delete process.env.EXECUTION_BACKEND
})

describe("runInQuickJs", () => {
  it("runs a function extractor and returns records", async () => {
    const result = await runInQuickJs(
      `function run(input) {
        return [{ title: "Ada", hasHtml: Boolean(input.html) }];
      }`,
      PAGE
    )
    expect(result.error).toBeUndefined()
    expect(result.output).toEqual([{ title: "Ada", hasHtml: true }])
  })

  it("runs an arrow extractor", async () => {
    const result = await runInQuickJs(
      `const run = (input) => [{ markdown: input.markdown }];`,
      PAGE
    )
    expect(result.error).toBeUndefined()
    expect(result.output).toEqual([{ markdown: "# Ada" }])
  })

  it("runs a module.exports extractor", async () => {
    const result = await runInQuickJs(
      `module.exports = function run(input) {
        return [{ ok: true, html: input.html.slice(0, 8) }];
      }`,
      PAGE
    )
    expect(result.error).toBeUndefined()
    expect(result.output).toEqual([{ ok: true, html: "<article" }])
  })

  it("loads page input via page.get and does not embed HTML in source", async () => {
    const html = "<p>secret-payload</p>"
    const source = `function run(input) { return [{ html: input.html }]; }`
    expect(wrapExtractorForRun(source)).not.toContain("secret-payload")

    const result = await runInQuickJs(source, { html, markdown: "" })
    expect(result.error).toBeUndefined()
    expect(result.output).toEqual([{ html }])
  })

  it("captures console.log in logs", async () => {
    const result = await runInQuickJs(
      `function run(input) {
        console.log("found", input.markdown);
        return [];
      }`,
      PAGE
    )
    expect(result.error).toBeUndefined()
    expect(result.logs.some((line) => line.includes("found") && line.includes("# Ada"))).toBe(
      true
    )
  })

  it("returns an error when run is missing", async () => {
    const result = await runInQuickJs(`const x = 1;`, PAGE)
    expect(result.output).toBeUndefined()
    expect(result.error).toMatch(/callable run\(input\)/)
  })

  it("returns an error when the guest throws", async () => {
    const result = await runInQuickJs(
      `function run() { throw new Error("boom from guest"); }`,
      PAGE
    )
    expect(result.output).toBeUndefined()
    expect(result.error).toMatch(/boom from guest/)
  })

  it("times out an infinite loop", async () => {
    const result = await runInQuickJs(
      `function run() { while (true) {} }`,
      PAGE,
      200
    )
    expect(result.output).toBeUndefined()
    expect(result.error).toBeTruthy()
    expect(result.errorCode).toBe("RUN_TIMEOUT")
  })

  it("returns RUN_ABORTED when the abort signal is already aborted", async () => {
    const abortSignal = AbortSignal.abort()
    const result = await runInQuickJs(
      `function run() { return [{ ok: true }]; }`,
      PAGE,
      4000,
      abortSignal
    )
    expect(result.output).toBeUndefined()
    expect(result.errorCode).toBe("RUN_ABORTED")
  })

  it("does not leak fetch, require, or process", async () => {
    const result = await runInQuickJs(
      `function run() {
        const leaks = [];
        if (typeof fetch === "function") leaks.push("fetch");
        if (typeof require === "function") leaks.push("require");
        try { if (process) leaks.push("process"); } catch (_) {}
        return [{ leaks }];
      }`,
      PAGE
    )
    expect(result.error).toBeUndefined()
    expect(result.output).toEqual([{ leaks: [] }])
  })

  it("accepts large page HTML through the host function", async () => {
    const html = `<div>${"x".repeat(1_000_000)}</div>`
    const result = await runInQuickJs(
      `function run(input) { return [{ length: input.html.length }]; }`,
      { html, markdown: "" }
    )
    expect(result.error).toBeUndefined()
    expect(result.output).toEqual([{ length: html.length }])
  })
})
