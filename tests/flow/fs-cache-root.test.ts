import { afterEach, describe, expect, it, vi } from "vitest"

const ORIGINAL = {
  VERCEL: process.env.VERCEL,
  VERCEL_ENV: process.env.VERCEL_ENV,
  AWS_LAMBDA_FUNCTION_NAME: process.env.AWS_LAMBDA_FUNCTION_NAME,
  COMPILEFLOW_CACHE_DIR: process.env.COMPILEFLOW_CACHE_DIR,
  COMPILEFLOW_DATA_DIR: process.env.COMPILEFLOW_DATA_DIR,
}

afterEach(() => {
  for (const [key, value] of Object.entries(ORIGINAL)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  vi.resetModules()
})

describe("fs-cache root on serverless", () => {
  it("uses /tmp/compileflow-cache when VERCEL is set", async () => {
    process.env.VERCEL = "1"
    delete process.env.COMPILEFLOW_CACHE_DIR
    vi.resetModules()

    const { cacheRoot } = await import("@/lib/cache/fs-cache")
    expect(cacheRoot()).toBe("/tmp/compileflow-cache")
  })

  it("honors COMPILEFLOW_CACHE_DIR override", async () => {
    process.env.VERCEL = "1"
    process.env.COMPILEFLOW_CACHE_DIR = "/custom/cache"
    vi.resetModules()

    const { cacheRoot } = await import("@/lib/cache/fs-cache")
    expect(cacheRoot()).toBe("/custom/cache")
  })

  it("uses /tmp for writable data dirs on Vercel", async () => {
    process.env.VERCEL = "1"
    delete process.env.COMPILEFLOW_DATA_DIR
    vi.resetModules()

    const { resolveWritableDataDir } = await import("@/lib/cache/fs-cache")
    expect(resolveWritableDataDir("output")).toBe("/tmp/compileflow-data/output")
  })

  it("keeps cwd .cache locally when not on Vercel", async () => {
    delete process.env.VERCEL
    delete process.env.VERCEL_ENV
    delete process.env.AWS_LAMBDA_FUNCTION_NAME
    delete process.env.COMPILEFLOW_CACHE_DIR
    vi.resetModules()

    const path = await import("node:path")
    const { cacheRoot } = await import("@/lib/cache/fs-cache")
    expect(cacheRoot()).toBe(path.resolve(process.cwd(), ".cache"))
  })
})
