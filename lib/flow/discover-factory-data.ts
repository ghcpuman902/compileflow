import type { DiscoverFactoryData } from "@/lib/flow/canvas-types"
import {
  DEFAULT_CONFIDENCE_THRESHOLD,
  MAX_PROBE_URLS,
} from "@/lib/workflow/pipeline-config"

export const makeDiscoverFactoryData = (): DiscoverFactoryData => ({
  kind: "discover-factory",
  confidenceThreshold: DEFAULT_CONFIDENCE_THRESHOLD,
  maxDiscoverPages: MAX_PROBE_URLS,
  extraContext: "",
  phase: "idle",
  settingsLocked: false,
  activitySteps: [],
  spiderNodeId: null,
  previewNodeId: null,
  spiderNested: false,
  embeddedSpider: null,
  discovery: null,
  pendingDiscovery: null,
  selectedSuggestionIndex: 0,
})
