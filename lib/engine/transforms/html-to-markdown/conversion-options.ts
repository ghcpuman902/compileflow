export type ConversionProfileId = "ai-ready" | "faithful" | "referenced"

export type ImageMode = "auto" | "keep-safe-urls" | "describe-only"

export type LinkMode = "clean" | "preserve-safe"

export type SourceNoteMode = "when-needed" | "always"

export type ConversionOptions = {
  profileId?: ConversionProfileId
  imageMode?: ImageMode
  linkMode?: LinkMode
  sourceNoteMode?: SourceNoteMode
  removeHiddenContent?: boolean
}

export type ResolvedConversionOptions = {
  profileId: ConversionProfileId
  imageMode: ImageMode
  linkMode: LinkMode
  sourceNoteMode: SourceNoteMode
  removeHiddenContent: boolean
}

const PROFILE_DEFAULTS: Record<
  ConversionProfileId,
  Omit<ResolvedConversionOptions, "profileId">
> = {
  "ai-ready": {
    imageMode: "auto",
    linkMode: "clean",
    sourceNoteMode: "when-needed",
    removeHiddenContent: true,
  },
  faithful: {
    imageMode: "keep-safe-urls",
    linkMode: "preserve-safe",
    sourceNoteMode: "when-needed",
    removeHiddenContent: true,
  },
  referenced: {
    imageMode: "auto",
    linkMode: "clean",
    sourceNoteMode: "always",
    removeHiddenContent: true,
  },
}

export const DEFAULT_PROFILE_ID: ConversionProfileId = "ai-ready"

export const resolveConversionOptions = (
  options?: ConversionOptions,
): ResolvedConversionOptions => {
  const profileId = options?.profileId ?? DEFAULT_PROFILE_ID
  const profile = PROFILE_DEFAULTS[profileId]

  return {
    profileId,
    imageMode: options?.imageMode ?? profile.imageMode,
    linkMode: options?.linkMode ?? profile.linkMode,
    sourceNoteMode: options?.sourceNoteMode ?? profile.sourceNoteMode,
    removeHiddenContent:
      options?.removeHiddenContent ?? profile.removeHiddenContent,
  }
}
