import { describe, expect, it, vi } from "vitest"

import { createDebouncedWorkspaceWriter } from "@/lib/flow/workspace-store"

describe("createDebouncedWorkspaceWriter", () => {
  it("does not re-notify the same save state on repeated schedule calls", () => {
    vi.useFakeTimers()
    const onSaveStateChange = vi.fn()
    const writer = createDebouncedWorkspaceWriter(
      "ws-test",
      300,
      onSaveStateChange,
    )

    writer.schedule({ nodes: [] })
    writer.schedule({ nodes: [] })
    writer.schedule({ edges: [] })

    expect(onSaveStateChange).toHaveBeenCalledTimes(1)
    expect(onSaveStateChange).toHaveBeenCalledWith("dirty")

    vi.useRealTimers()
    writer.cancel()
  })
})
