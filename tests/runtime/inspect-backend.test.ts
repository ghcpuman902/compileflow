import { afterEach, describe, expect, it } from "vitest"

import { getInspectBackend } from "@/lib/runtime/backends"

const saved = { ...process.env }

afterEach(() => {
  for (const key of [
    "INSPECT_BACKEND",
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

describe("inspect backend routing", () => {
  it("defaults to local off Vercel", () => {
    delete process.env.INSPECT_BACKEND
    delete process.env.VERCEL
    delete process.env.VERCEL_ENV
    expect(getInspectBackend()).toBe("local")
  })

  it("falls back to local when sandbox is set without credentials", () => {
    process.env.INSPECT_BACKEND = "sandbox"
    delete process.env.VERCEL
    delete process.env.VERCEL_ENV
    delete process.env.VERCEL_OIDC_TOKEN
    delete process.env.VERCEL_TOKEN
    delete process.env.VERCEL_TEAM_ID
    delete process.env.VERCEL_PROJECT_ID
    expect(getInspectBackend()).toBe("local")
  })

  it("keeps sandbox on Vercel", () => {
    process.env.INSPECT_BACKEND = "sandbox"
    process.env.VERCEL = "1"
    expect(getInspectBackend()).toBe("sandbox")
  })
})
