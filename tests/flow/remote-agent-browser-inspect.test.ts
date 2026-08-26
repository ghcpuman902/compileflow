import { beforeEach, describe, expect, it, vi } from "vitest"

const { close, exec, create } = vi.hoisted(() => ({
  close: vi.fn().mockResolvedValue(undefined),
  exec: vi.fn(),
  create: vi.fn(),
}))

vi.mock("remote-agent-browser", () => ({
  AgentBrowser: { create },
  createBrowserClient: vi.fn(),
}))

vi.mock("@/lib/runtime/backends", () => ({
  getInspectBackend: vi.fn(() => "sandbox"),
  sandboxCredentialsConfigured: vi.fn(() => true),
}))

vi.mock("@/lib/cache/fs-cache", () => ({
  hashKey: (value: string) => `hash-${value.length}`,
}))

import { deepInspect } from "@/lib/discovery/agent-browser"
import { AgentBrowser } from "remote-agent-browser"

beforeEach(() => {
  vi.clearAllMocks()
  create.mockResolvedValue({
    session: "disc-test",
    exec,
    run: vi.fn(),
    close,
  })
  exec.mockImplementation(async (command: string, options?: { args?: string[] }) => {
    if (command === "open") {
      return {
        ok: true,
        data: { url: "https://example.com" },
        args: [],
        exitCode: 0,
        stdout: "",
        stderr: "",
      }
    }
    if (command === "wait") {
      return { ok: true, args: [], exitCode: 0, stdout: "", stderr: "" }
    }
    if (command === "snapshot") {
      return {
        ok: true,
        data: { snapshot: "- document" },
        args: [],
        exitCode: 0,
        stdout: "",
        stderr: "",
      }
    }
    if (command === "eval") {
      const js = String(options?.args?.[0] ?? "")
      if (js.includes("outerHTML")) {
        return {
          ok: true,
          data: { result: "<html><body>hi</body></html>" },
          args: [],
          exitCode: 0,
          stdout: "",
          stderr: "",
        }
      }
      return {
        ok: true,
        data: { result: { groups: [] } },
        args: [],
        exitCode: 0,
        stdout: "",
        stderr: "",
      }
    }
    return { ok: false, args: [], exitCode: 1, stdout: "", stderr: "unknown" }
  })
})

describe("deepInspect via remote-agent-browser", () => {
  it("uses a single AgentBrowser.create session for open/wait/snapshot/eval then close", async () => {
    const result = await deepInspect(
      "https://example.com/page",
      "return { ok: true }"
    )

    expect(AgentBrowser.create).toHaveBeenCalledTimes(1)
    expect(AgentBrowser.create).toHaveBeenCalledWith(
      expect.objectContaining({
        session: expect.stringMatching(/^disc-/),
        timeoutMs: 180_000,
      })
    )

    const commands = exec.mock.calls.map((call) => call[0] as string)
    expect(commands).toEqual(["open", "wait", "snapshot", "eval", "eval"])
    expect(close).toHaveBeenCalledTimes(1)

    expect(result.unavailable).toBe(false)
    expect(result.snapshot).toBe("- document")
    expect(result.html).toBe("<html><body>hi</body></html>")
    expect(result.evalResult).toEqual({ groups: [] })
  })

  it("degrades to unavailable when open fails and still closes the session", async () => {
    exec.mockImplementation(async (command: string) => {
      if (command === "open") {
        return {
          ok: false,
          args: [],
          exitCode: 1,
          stdout: "",
          stderr: "nav failed",
        }
      }
      return { ok: true, args: [], exitCode: 0, stdout: "", stderr: "" }
    })

    const result = await deepInspect("https://example.com/bad", "return 1")

    expect(result).toEqual({ unavailable: true })
    expect(AgentBrowser.create).toHaveBeenCalledTimes(1)
    expect(close).toHaveBeenCalledTimes(1)
    expect(exec.mock.calls.map((c) => c[0])).toEqual(["open"])
  })

  it("degrades to unavailable when AgentBrowser.create throws", async () => {
    create.mockRejectedValue(new Error("sandbox quota"))

    const result = await deepInspect("https://example.com/x", "return 1")

    expect(result).toEqual({ unavailable: true })
    expect(close).not.toHaveBeenCalled()
  })
})
