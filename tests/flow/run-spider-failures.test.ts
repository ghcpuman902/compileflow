import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/cache/fs-cache", () => ({
  cacheGet: vi.fn(),
  cacheSet: vi.fn().mockResolvedValue(undefined),
  hashKey: (value: string) => `hash-${value.length}`,
}))
vi.mock("@/lib/discovery/agent-browser", () => ({
  quickRead: vi.fn().mockResolvedValue({ textLength: 0 }),
}))
vi.mock("@/lib/discovery/inspect", () => ({
  inspectUrl: vi.fn(),
}))
vi.mock("@/lib/runtime", () => ({
  runExtractor: vi.fn(),
}))
vi.mock("@/lib/trace/trace", () => ({
  traceEvent: vi.fn().mockResolvedValue(undefined),
}))

import { cacheGet } from "@/lib/cache/fs-cache"
import { inspectUrl } from "@/lib/discovery/inspect"
import { runExtractor } from "@/lib/runtime"
import { runSpiderAcrossUrls } from "@/lib/build/run-spider"

const mockCacheGet = vi.mocked(cacheGet)
const mockInspectUrl = vi.mocked(inspectUrl)
const mockRunExtractor = vi.mocked(runExtractor)

const TOOL = { source: "return input" }

const pageFor = (url: string) =>
  ({ url, markdown: "# page", snapshot: "<html><body>hello world</body></html>" }) as never

beforeEach(() => {
  vi.clearAllMocks()
  // First call resolves the frozen tool; later calls resolve raw pages.
  mockCacheGet.mockImplementation(async (namespace: string) =>
    namespace === "tools" ? (TOOL as never) : null,
  )
})

describe("runSpiderAcrossUrls failure aggregation", () => {
  it("throws when no frozen tool exists", async () => {
    mockCacheGet.mockResolvedValue(null as never)
    await expect(
      runSpiderAcrossUrls({
        runId: "r1",
        urls: ["https://a.com"],
      }),
    ).rejects.toThrow(/build it first/)
  })

  it("collects inspection failures without aborting the run", async () => {
    mockInspectUrl.mockImplementation(async (url: string) => {
      if (url === "https://bad.com") throw new Error("timeout fetching page")
      return pageFor(url)
    })
    mockRunExtractor.mockResolvedValue({ output: [{ id: 1 }] } as never)

    const result = await runSpiderAcrossUrls({
      runId: "r1",
      urls: ["https://good.com", "https://bad.com", "https://also-good.com"],
      concurrency: 2,
    })

    expect(result.urlsRequested).toBe(3)
    expect(result.urlsRun).toBe(2)
    expect(result.records).toHaveLength(2)
    expect(result.failures).toEqual([
      {
        url: "https://bad.com",
        error: "Inspection failed: timeout fetching page",
      },
    ])
  })

  it("collects extractor failures separately", async () => {
    mockInspectUrl.mockImplementation(async (url: string) => pageFor(url))
    mockRunExtractor.mockImplementation(async () => {
      return mockRunExtractor.mock.calls.length === 1
        ? ({ error: "ReferenceError: x is not defined" } as never)
        : ({ output: [{ id: 2 }] } as never)
    })

    const result = await runSpiderAcrossUrls({
      runId: "r1",
      urls: ["https://first.com", "https://second.com"],
      concurrency: 1,
    })

    expect(result.urlsRun).toBe(1)
    expect(result.failures).toHaveLength(1)
    expect(result.failures[0].url).toBe("https://first.com")
    expect(result.failures[0].error).toMatch(/^Extractor failed: ReferenceError/)
  })

  it("truncates long error messages to 200 characters", async () => {
    mockInspectUrl.mockRejectedValue(new Error("x".repeat(500)))

    const result = await runSpiderAcrossUrls({
      runId: "r1",
      urls: ["https://a.com"],
    })

    expect(result.failures).toHaveLength(1)
    expect(result.failures[0].error.length).toBeLessThanOrEqual(
      "Inspection failed: ".length + 200,
    )
  })

  it("stops when abortSignal is already aborted", async () => {
    mockInspectUrl.mockImplementation(async (url: string) => pageFor(url))
    mockRunExtractor.mockResolvedValue({ output: [{ ok: true }] } as never)

    await expect(
      runSpiderAcrossUrls({
        runId: "r1",
        urls: ["https://1.com"],
        abortSignal: AbortSignal.abort(),
      }),
    ).rejects.toThrow()
    expect(mockInspectUrl).not.toHaveBeenCalled()
  })

  it("runs every URL (no silent drop) with concurrency", async () => {
    mockInspectUrl.mockImplementation(async (url: string) => pageFor(url))
    mockRunExtractor.mockResolvedValue({ output: [{ ok: true }] } as never)

    const result = await runSpiderAcrossUrls({
      runId: "r1",
      urls: ["https://1.com", "https://2.com", "https://3.com"],
      concurrency: 2,
    })

    expect(result.urlsRequested).toBe(3)
    expect(result.urlsRun).toBe(3)
    expect(result.failures).toHaveLength(0)
    expect(mockInspectUrl).toHaveBeenCalledTimes(3)
  })
})
