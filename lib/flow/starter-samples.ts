import type { FlowPresetId } from "@/lib/flow/flow-presets"

/** Ian Visits London calendar — default Discover seed (listing page). */
export const IANVISITS_CALENDAR_URL =
  "https://www.ianvisits.co.uk/calendar/" as const

/** Open House London listings — same page shape, used by other starters. */
export const OPEN_HOUSE_LISTING_URLS = [
  "https://programme.openhouse.org.uk/listings/13867",
  "https://programme.openhouse.org.uk/listings/13864",
  "https://programme.openhouse.org.uk/listings/13791",
  "https://programme.openhouse.org.uk/listings/13731",
  "https://programme.openhouse.org.uk/listings/13685",
  "https://programme.openhouse.org.uk/listings/13437",
  "https://programme.openhouse.org.uk/listings/10238",
  "https://programme.openhouse.org.uk/listings/12009",
] as const

const OPEN_HOUSE_EVENTS_JSON = JSON.stringify(
  [
    {
      id: 13685,
      title: "Barbican Conservatory",
      category: "garden",
      format: "Guided tour",
      architect: "Chamberlin, Powell and Bon, 1982",
      url: "https://programme.openhouse.org.uk/listings/13685",
    },
    {
      id: 13791,
      title: "St Olave Hart Street",
      category: "religious",
      format: "Drop in / Guided tour",
      year: 1450,
      url: "https://programme.openhouse.org.uk/listings/13791",
    },
    {
      id: 13731,
      title: "Hidden City: Lost rivers, super sewers and sacred springs",
      category: "walk/tour",
      format: "Walking tour",
      url: "https://programme.openhouse.org.uk/listings/13731",
    },
    {
      id: 13437,
      title: "London Mithraeum Bloomberg SPACE",
      category: "miscellaneous",
      format: "Drop in",
      architect: "Foster and Partners, 2010",
      url: "https://programme.openhouse.org.uk/listings/13437",
    },
    {
      id: 10238,
      title: "The Great Fire of London",
      category: "walk/tour",
      format: "Walking tour",
      url: "https://programme.openhouse.org.uk/listings/10238",
    },
  ],
  null,
  2,
)

export type StarterSampleContent = {
  /** Text / URL node body (one URL per line for discover). */
  text: string
  /** Prefill for LLM prompt node when present. */
  llmPrompt?: string
}

export const STARTER_SAMPLE_CONTENT: Record<FlowPresetId, StarterSampleContent> =
  {
    discover: {
      text: IANVISITS_CALENDAR_URL,
    },
    "text-preview": {
      text: OPEN_HOUSE_EVENTS_JSON,
    },
    "ask-llm": {
      text: OPEN_HOUSE_EVENTS_JSON,
      llmPrompt: `You are summarizing Open House London events.

From the JSON input:
1. Group events by category.
2. Return markdown with a table: title | category | format | url
3. Add a one-sentence intro mentioning how many events there are.`,
    },
    "clean-text": {
      text: `Open   House London 2026 — sample listings


Walking tour:  Historic Monasteries of London
Before 1540 London was home to over 40 monasteries, priories and nunneries.


Guided tour:   Barbican Conservatory
Join us to explore the architectural history and future of the City's iconic glasshouse.


Drop in:  London Mithraeum Bloomberg SPACE
Bloomberg's European headquarters contains an art gallery and a Roman temple.`,
    },
  }

export const getStarterSampleContent = (
  presetId: FlowPresetId,
): StarterSampleContent => STARTER_SAMPLE_CONTENT[presetId]
