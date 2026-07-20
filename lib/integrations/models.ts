/**
 * AI Gateway model ids (provider/model strings).
 * On Vercel, OIDC auth is automatic; locally use `vercel env pull` or AI_GATEWAY_API_KEY.
 */
export const DEFAULT_CHAT_MODEL = "google/gemini-2.5-flash"

export const DEFAULT_FACTORY_MODEL =
  process.env.FACTORY_MODEL ?? DEFAULT_CHAT_MODEL
