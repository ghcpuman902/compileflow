const MATH_PLACEHOLDER = "[Math expression]"

const MATH_SELECTOR = [
  "span.MathJax",
  "span.math",
  "span.katex",
  "code.language-math",
  "code.language-latex",
].join(", ")

export const applyGithubExtrasFallbacks = (root: HTMLElement): void => {
  root.querySelectorAll(MATH_SELECTOR).forEach((element) => {
    const text = (element.textContent || "").replace(/\s+/g, " ").trim()
    if (!text) {
      element.textContent = MATH_PLACEHOLDER
    }
  })
}
