import {
  resolveConversionOptions,
  type ConversionOptions,
  type ResolvedConversionOptions,
} from "./conversion-options"
import {
  estimateImageMarkdownCost,
  isNavigableHttpUrl,
  resolveUrl,
  sanitizeHref,
  truncateUrlForDisplay,
  type SanitizeHrefMode,
} from "./url-utils"

export type PageContext = {
  pageUrl: string
  pageTitle: string
}

export type ImageMetadata = {
  index: number
  src: string
  description: string
  width: number
  height: number
  area: number
  isDecorative: boolean
  isLinked: boolean
  cost: number
}

export type SanitizeReport = {
  imagesSummarized: boolean
  linksCleaned: boolean
  hiddenRemoved: boolean
  keptImageCount: number
  summarizedImageCount: number
  removedImageCount: number
  sourceNoteNeeded: boolean
}

export type SanitizeResult = {
  root: HTMLElement
  report: SanitizeReport
}

export type ImagePolicyDecision = {
  keepFull: boolean[]
  budget: number
  keptCount: number
  summarizedCount: number
  removedCount: number
}

const MIN_IMAGE_BUDGET = 2_000
const MAX_IMAGE_BUDGET = 8_000
const SINGLE_IMAGE_HARD_CEILING = 64 * 1024
const MAX_KEPT_IMAGES = 6
const TINY_AREA = 32 * 32
const MEANINGFUL_DESCRIPTION_MIN = 3

const createEmptyReport = (): SanitizeReport => ({
  imagesSummarized: false,
  linksCleaned: false,
  hiddenRemoved: false,
  keptImageCount: 0,
  summarizedImageCount: 0,
  removedImageCount: 0,
  sourceNoteNeeded: false,
})

const normalizeWhitespace = (value: string): string =>
  value.replace(/\s+/g, " ").trim()

export const computeImageBudget = (textLength: number): number => {
  return Math.min(
    MAX_IMAGE_BUDGET,
    Math.max(MIN_IMAGE_BUDGET, Math.floor(textLength * 0.2)),
  )
}

export const computeMaxKeepCount = (meaningfulCount: number): number => {
  if (meaningfulCount <= 0) {
    return 0
  }

  return Math.min(
    MAX_KEPT_IMAGES,
    Math.max(1, Math.ceil(Math.sqrt(meaningfulCount))),
  )
}

const scoreImage = (image: ImageMetadata): number => {
  const descriptionScore =
    image.description.length >= MEANINGFUL_DESCRIPTION_MIN ? 40 : 0
  const areaScore = Math.min(30, Math.log10(Math.max(image.area, 1) + 1) * 10)
  const linkedScore = image.isLinked ? 15 : 0
  const orderScore = Math.max(0, 10 - image.index)
  return descriptionScore + areaScore + linkedScore + orderScore
}

export const decideImagePolicy = (
  images: ImageMetadata[],
  textLength: number,
  imageMode: ResolvedConversionOptions["imageMode"] = "auto",
): ImagePolicyDecision => {
  const budget = computeImageBudget(textLength)
  const keepFull = images.map(() => false)

  if (images.length === 0) {
    return {
      keepFull,
      budget,
      keptCount: 0,
      summarizedCount: 0,
      removedCount: 0,
    }
  }

  const meaningful = images.filter((image) => !image.isDecorative)

  if (imageMode === "describe-only") {
    return {
      keepFull,
      budget,
      keptCount: 0,
      summarizedCount: meaningful.length,
      removedCount: images.length - meaningful.length,
    }
  }

  if (imageMode === "keep-safe-urls") {
    let keptCount = 0
    for (const image of meaningful) {
      if (image.cost <= SINGLE_IMAGE_HARD_CEILING) {
        keepFull[image.index] = true
        keptCount += 1
      }
    }
    return {
      keepFull,
      budget,
      keptCount,
      summarizedCount: meaningful.length - keptCount,
      removedCount: images.length - meaningful.length,
    }
  }

  if (meaningful.length === 1) {
    const only = meaningful[0]
    if (only.cost <= SINGLE_IMAGE_HARD_CEILING) {
      keepFull[only.index] = true
      return {
        keepFull,
        budget,
        keptCount: 1,
        summarizedCount: 0,
        removedCount: images.length - 1,
      }
    }
  }

  const totalCost = meaningful.reduce((sum, image) => sum + image.cost, 0)
  if (totalCost <= budget) {
    for (const image of meaningful) {
      keepFull[image.index] = true
    }
    return {
      keepFull,
      budget,
      keptCount: meaningful.length,
      summarizedCount: 0,
      removedCount: images.length - meaningful.length,
    }
  }

  const ranked = [...meaningful].sort((left, right) => {
    const scoreDelta = scoreImage(right) - scoreImage(left)
    if (scoreDelta !== 0) {
      return scoreDelta
    }
    return left.index - right.index
  })

  const maxKeep = computeMaxKeepCount(meaningful.length)
  let usedBudget = 0
  let keptCount = 0

  for (const image of ranked) {
    if (keptCount >= maxKeep) {
      break
    }
    if (usedBudget + image.cost > budget && keptCount > 0) {
      continue
    }
    if (
      image.cost > budget &&
      keptCount === 0 &&
      image.cost > SINGLE_IMAGE_HARD_CEILING
    ) {
      continue
    }
    if (image.cost > budget && keptCount === 0) {
      if (
        !isNavigableHttpUrl(image.src) ||
        image.cost > SINGLE_IMAGE_HARD_CEILING
      ) {
        continue
      }
    }

    keepFull[image.index] = true
    usedBudget += image.cost
    keptCount += 1
  }

  const summarizedCount = meaningful.filter(
    (image) => !keepFull[image.index],
  ).length
  const removedCount = images.filter((image) => image.isDecorative).length

  return {
    keepFull,
    budget,
    keptCount,
    summarizedCount,
    removedCount,
  }
}

export const buildImagePlaceholder = (
  imageNumber: number,
  description: string,
  src: string,
): string => {
  const label = description || `Image ${imageNumber}`
  if (isNavigableHttpUrl(src)) {
    return `[Image ${imageNumber}: ${label} — source: ${truncateUrlForDisplay(src)}]`
  }
  return `[Image ${imageNumber}: ${label}]`
}

export const buildSourceNote = (
  page: PageContext,
  report: SanitizeReport,
  sourceNoteMode: ResolvedConversionOptions["sourceNoteMode"] = "when-needed",
): string | null => {
  const shouldInclude = sourceNoteMode === "always" || report.sourceNoteNeeded

  if (!shouldInclude) {
    return null
  }

  const title = page.pageTitle || "Source page"
  const lines = [`Source page: [${title}](${page.pageUrl})`]

  if (report.imagesSummarized) {
    lines.push(
      "Some images were summarized to keep this copy within a typical chat reply. Full originals are on the source page and can be inspected with a browser tool.",
    )
  } else if (report.linksCleaned) {
    lines.push(
      "Some links were cleaned or resolved against the source page for readability.",
    )
  } else if (sourceNoteMode === "always") {
    lines.push("Copied from the selected page content.")
  }

  return lines.join("\n")
}

const getAttr = (element: Element, name: string): string => {
  return normalizeWhitespace(element.getAttribute(name) || "")
}

const isExplicitlyHidden = (element: Element): boolean => {
  if (element.nodeType !== 1) {
    return false
  }

  if (
    element.hasAttribute("hidden") ||
    element.getAttribute("aria-hidden") === "true"
  ) {
    return true
  }

  const styleAttr = element.getAttribute("style") || ""
  if (
    /display\s*:\s*none/i.test(styleAttr) ||
    /visibility\s*:\s*hidden/i.test(styleAttr)
  ) {
    return true
  }

  const style = (element as HTMLElement).style
  if (style && (style.display === "none" || style.visibility === "hidden")) {
    return true
  }

  return false
}

const removeHiddenElements = (root: HTMLElement): boolean => {
  let removed = false
  const candidates = [...root.querySelectorAll("*")]

  for (const element of candidates) {
    if (!element.isConnected) {
      continue
    }
    if (!isExplicitlyHidden(element)) {
      continue
    }
    element.remove()
    removed = true
  }

  return removed
}

const getNearbyText = (image: HTMLImageElement): string => {
  const figure = image.closest("figure")
  if (figure) {
    const caption = figure.querySelector("figcaption")
    if (caption?.textContent) {
      return normalizeWhitespace(caption.textContent)
    }
  }

  const parent = image.parentElement
  if (parent) {
    const clone = parent.cloneNode(true) as HTMLElement
    clone.querySelectorAll("img, script, style").forEach((node) => node.remove())
    const text = normalizeWhitespace(clone.textContent || "")
    if (
      text.length >= MEANINGFUL_DESCRIPTION_MIN &&
      text.length <= 160
    ) {
      return text
    }
  }

  return ""
}

const resolveImageSource = (
  image: HTMLImageElement,
  baseUrl: string,
): string => {
  const candidates = [
    image.currentSrc,
    image.getAttribute("src"),
    image.getAttribute("data-src"),
    image.getAttribute("data-original"),
  ]

  const srcset = image.getAttribute("srcset")
  if (srcset) {
    const first = srcset.split(",")[0]?.trim().split(/\s+/)[0]
    if (first) {
      candidates.push(first)
    }
  }

  for (const candidate of candidates) {
    if (!candidate) {
      continue
    }
    const resolved = resolveUrl(candidate, baseUrl)
    if (resolved) {
      return resolved
    }
    if (candidate.startsWith("data:image")) {
      return candidate
    }
  }

  return image.getAttribute("src") || ""
}

const collectImageDescription = (image: HTMLImageElement): string => {
  const labelledBy = getAttr(image, "aria-labelledby")
  if (labelledBy && image.ownerDocument) {
    const parts = labelledBy
      .split(/\s+/)
      .map((id) => image.ownerDocument?.getElementById(id)?.textContent || "")
      .map(normalizeWhitespace)
      .filter(Boolean)
    if (parts.length > 0) {
      return parts.join(" ")
    }
  }

  return (
    getAttr(image, "aria-label") ||
    getAttr(image, "alt") ||
    getAttr(image, "title") ||
    getNearbyText(image)
  )
}

const getRenderedSize = (
  image: HTMLImageElement,
  metadata?: Map<HTMLImageElement, { width: number; height: number }>,
): { width: number; height: number } => {
  const fromMap = metadata?.get(image)
  if (fromMap) {
    return fromMap
  }

  const width =
    image.width ||
    Number(image.getAttribute("width")) ||
    image.naturalWidth ||
    0
  const height =
    image.height ||
    Number(image.getAttribute("height")) ||
    image.naturalHeight ||
    0

  return { width, height }
}

export const collectImageMetadata = (
  root: HTMLElement,
  baseUrl: string,
  sizeMetadata?: Map<HTMLImageElement, { width: number; height: number }>,
): ImageMetadata[] => {
  return [...root.querySelectorAll("img")].map((image, index) => {
    const src = resolveImageSource(image, baseUrl)
    const description = collectImageDescription(image)
    const { width, height } = getRenderedSize(image, sizeMetadata)
    const area = Math.max(0, width) * Math.max(0, height)
    const role = getAttr(image, "role").toLowerCase()
    const alt = getAttr(image, "alt")
    const isDecorative =
      role === "presentation" ||
      role === "none" ||
      (alt === "" &&
        description.length < MEANINGFUL_DESCRIPTION_MIN &&
        area > 0 &&
        area <= TINY_AREA) ||
      (description.length < MEANINGFUL_DESCRIPTION_MIN &&
        area > 0 &&
        area <= TINY_AREA)

    return {
      index,
      src,
      description,
      width,
      height,
      area,
      isDecorative,
      isLinked: Boolean(image.closest("a[href]")),
      cost: estimateImageMarkdownCost(src, description),
    }
  })
}

const unwrapElement = (element: Element): void => {
  const parent = element.parentNode
  if (!parent) {
    element.remove()
    return
  }

  while (element.firstChild) {
    parent.insertBefore(element.firstChild, element)
  }
  element.remove()
}

const replaceImageWithText = (
  image: HTMLImageElement,
  text: string,
): void => {
  const textNode = image.ownerDocument?.createTextNode(text)
  if (!textNode) {
    image.remove()
    return
  }
  image.replaceWith(textNode)
}

const sanitizeAnchors = (
  root: HTMLElement,
  baseUrl: string,
  linkMode: SanitizeHrefMode,
): boolean => {
  let changed = false
  const anchors = [...root.querySelectorAll("a[href]")]

  for (const anchor of anchors) {
    const rawHref = anchor.getAttribute("href") || ""
    const result = sanitizeHref(rawHref, baseUrl, linkMode)

    if (!result.href) {
      unwrapElement(anchor)
      changed = true
      continue
    }

    if (result.changed && result.href !== rawHref) {
      anchor.setAttribute("href", result.href)
      changed = true
    }
  }

  return changed
}

const applyImagePolicy = (
  root: HTMLElement,
  images: ImageMetadata[],
  decision: ImagePolicyDecision,
): Pick<
  SanitizeReport,
  | "keptImageCount"
  | "summarizedImageCount"
  | "removedImageCount"
  | "imagesSummarized"
> => {
  const imageElements = [...root.querySelectorAll("img")]
  let keptImageCount = 0
  let summarizedImageCount = 0
  let removedImageCount = 0
  let meaningfulNumber = 0

  imageElements.forEach((image, index) => {
    const meta = images[index]
    if (!meta) {
      image.remove()
      removedImageCount += 1
      return
    }

    if (meta.isDecorative) {
      image.remove()
      removedImageCount += 1
      return
    }

    meaningfulNumber += 1

    if (decision.keepFull[index]) {
      if (meta.src) {
        image.setAttribute("src", meta.src)
      }
      if (meta.description) {
        image.setAttribute("alt", meta.description)
      }
      keptImageCount += 1
      return
    }

    replaceImageWithText(
      image,
      buildImagePlaceholder(meaningfulNumber, meta.description, meta.src),
    )
    summarizedImageCount += 1
  })

  return {
    keptImageCount,
    summarizedImageCount,
    removedImageCount,
    imagesSummarized: summarizedImageCount > 0,
  }
}

const measureNonImageTextLength = (root: HTMLElement): number => {
  const clone = root.cloneNode(true) as HTMLElement
  clone.querySelectorAll("img").forEach((image) => image.remove())
  return normalizeWhitespace(clone.textContent || "").length
}

export const sanitizeSelection = (
  root: HTMLElement,
  page: PageContext,
  sizeMetadata?: Map<HTMLImageElement, { width: number; height: number }>,
  conversionOptions?: ConversionOptions,
): SanitizeResult => {
  const options = resolveConversionOptions(conversionOptions)
  const report = createEmptyReport()

  if (options.removeHiddenContent) {
    report.hiddenRemoved = removeHiddenElements(root)
  }

  report.linksCleaned = sanitizeAnchors(root, page.pageUrl, options.linkMode)

  const images = collectImageMetadata(root, page.pageUrl, sizeMetadata)
  const textLength = measureNonImageTextLength(root)
  const decision = decideImagePolicy(images, textLength, options.imageMode)
  const imageReport = applyImagePolicy(root, images, decision)

  report.keptImageCount = imageReport.keptImageCount
  report.summarizedImageCount = imageReport.summarizedImageCount
  report.removedImageCount = imageReport.removedImageCount
  report.imagesSummarized = imageReport.imagesSummarized
  report.sourceNoteNeeded =
    report.imagesSummarized ||
    report.linksCleaned ||
    options.sourceNoteMode === "always"

  return { root, report }
}
