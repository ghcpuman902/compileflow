import { describe, expect, it, vi } from "vitest"

import { withRetry } from "@/lib/workflow/retry"

describe("withRetry", () => {
  it("returns the first successful result without retrying", async () => {
    const fn = vi.fn().mockResolvedValue("ok")
    await expect(withRetry(fn, { attempts: 3, baseDelayMs: 1 })).resolves.toBe(
      "ok",
    )
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it("retries once and succeeds on the second attempt", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("transient"))
      .mockResolvedValue("recovered")
    const onRetry = vi.fn()

    await expect(
      withRetry(fn, { attempts: 2, baseDelayMs: 1, onRetry }),
    ).resolves.toBe("recovered")
    expect(fn).toHaveBeenCalledTimes(2)
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(onRetry.mock.calls[0][0]).toBeInstanceOf(Error)
    expect(onRetry.mock.calls[0][1]).toBe(1)
  })

  it("throws the last error after exhausting attempts", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("always fails"))
    await expect(
      withRetry(fn, { attempts: 2, baseDelayMs: 1 }),
    ).rejects.toThrow("always fails")
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it("fails fast when shouldRetry returns false", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("fatal"))
    await expect(
      withRetry(fn, {
        attempts: 3,
        baseDelayMs: 1,
        shouldRetry: () => false,
      }),
    ).rejects.toThrow("fatal")
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it("aborts before starting an attempt when the signal is aborted", async () => {
    const controller = new AbortController()
    controller.abort(new Error("cancelled"))
    const fn = vi.fn().mockResolvedValue("never")
    await expect(
      withRetry(fn, { attempts: 2, baseDelayMs: 1, signal: controller.signal }),
    ).rejects.toThrow("cancelled")
    expect(fn).not.toHaveBeenCalled()
  })

  it("aborts during the backoff delay", async () => {
    const controller = new AbortController()
    const fn = vi.fn().mockImplementation(() => {
      // Abort while the retry backoff sleep is pending.
      setTimeout(() => controller.abort(new Error("stopped")), 5)
      return Promise.reject(new Error("transient"))
    })
    await expect(
      withRetry(fn, {
        attempts: 2,
        baseDelayMs: 10_000,
        signal: controller.signal,
      }),
    ).rejects.toThrow("stopped")
    expect(fn).toHaveBeenCalledTimes(1)
  })
})
