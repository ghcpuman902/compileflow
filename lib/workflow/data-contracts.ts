/**
 * Versioned contracts shared by the workflow graph, Node Factory, persistence,
 * verification, and billing layers.
 *
 * Keep these shapes transport-safe: they are used in streamed events, cached
 * artefacts, database rows, and client state. Provider-specific details belong
 * behind adapters and should not leak into these contracts.
 */

export const DATA_CONTRACT_VERSION = 1 as const
export type DataContractVersion = typeof DATA_CONTRACT_VERSION

export type Ownership = {
  /** Supabase Auth user id. Optional while reading legacy anonymous data. */
  userId?: string
  workspaceId?: string
}

export type VersionedData = {
  schemaVersion?: DataContractVersion
}

// ---------------------------------------------------------------------------
// Workflow and factory execution
// ---------------------------------------------------------------------------

export type WorkflowRunStatus =
  | "queued"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled"

export type FactoryPhase =
  | "scope"
  | "study"
  | "plan"
  | "generate"
  | "test"
  | "verify"
  | "repair"
  | "freeze"

export type NodeExecutionStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "skipped"

export type WorkflowExecutionStrategy = "serial" | "parallel" | "pipeline" | "barrier"

export type WorkflowNodeState = {
  nodeId: string
  status: NodeExecutionStatus
  attempt: number
  startedAt?: string
  finishedAt?: string
  durationMs?: number
  error?: string
}

export type FactoryRunSnapshot = Ownership & VersionedData & {
  runId: string
  status: WorkflowRunStatus
  phase: FactoryPhase
  startedAt?: string
  updatedAt: string
  finishedAt?: string
  nodes: Record<string, WorkflowNodeState>
  error?: string
}

// ---------------------------------------------------------------------------
// Verification and evidence
// ---------------------------------------------------------------------------

export type VerificationLens =
  | "correctness"
  | "security"
  | "reproducibility"
  | "schema"

export type VerificationVerdict = {
  lens: VerificationLens
  real: boolean
  confidence?: number
  evidence?: string
  checkedAt: string
}

export type VerificationStatus = "passed" | "failed" | "inconclusive"

export type VerificationSummary = {
  status: VerificationStatus
  requiredVotes: number
  positiveVotes: number
  totalVotes: number
  verdicts: VerificationVerdict[]
}

export type HoldoutEvidence = {
  url: string
  recordCount: number
  sample?: unknown[]
  criteriaPassed: boolean
  verification?: VerificationSummary
}

// ---------------------------------------------------------------------------
// Model usage and credit accounting
// ---------------------------------------------------------------------------

export type AiTokenUsage = {
  inputTokens: number
  outputTokens: number
  totalTokens: number
  /** Billable application units after provider/model pricing is applied. */
  creditUnits: number
  model?: string
  provider?: string
}

export type CreditLedgerKind =
  | "top_up"
  | "reservation"
  | "capture"
  | "release"
  | "refund"
  | "adjustment"

export type BillingProvider = "stripe" | "shopify" | "mock"

export type CreditLedgerEntry = Ownership & VersionedData & {
  id: string
  kind: CreditLedgerKind
  /** Positive for credits added, negative for credits consumed. */
  creditUnits: number
  balanceAfter?: number
  reservationId?: string
  checkoutSessionId?: string
  usage?: AiTokenUsage
  provider?: BillingProvider
  providerEventId?: string
  idempotencyKey: string
  createdAt: string
  metadata?: Record<string, string>
}

export type CreditReservationStatus = "reserved" | "captured" | "released" | "expired"

export type CreditReservation = Ownership & VersionedData & {
  id: string
  creditUnits: number
  status: CreditReservationStatus
  purpose: "workflow-run" | "preview" | "other"
  runId?: string
  expiresAt: string
  createdAt: string
  capturedAt?: string
  releasedAt?: string
}

export type CreditBalance = Ownership & VersionedData & {
  creditUnits: number
  reservedCreditUnits: number
  updatedAt: string
}

export type TopUpPack = {
  id: string
  provider: BillingProvider
  creditUnits: number
  priceMinor: number
  currency: string
  active: boolean
}

export type CheckoutSessionStatus = "pending" | "paid" | "failed" | "expired" | "refunded"

export type CheckoutSession = Ownership & VersionedData & {
  id: string
  provider: BillingProvider
  topUpPackId: string
  status: CheckoutSessionStatus
  checkoutUrl?: string
  providerSessionId?: string
  createdAt: string
  completedAt?: string
}
