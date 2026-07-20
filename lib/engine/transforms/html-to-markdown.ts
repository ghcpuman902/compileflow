/**
 * Deterministic HTML → Markdown transform (ported from clipboardToMarkdown).
 * Accepts an HTML string + optional baseUrl for relative link resolution.
 * Server-only — uses jsdom.
 */
import "server-only"

import {
  DOMParser,
  Schema,
  Node as ProseMirrorNode,
} from "prosemirror-model"
import { schema } from "prosemirror-schema-basic"
import { addListNodes } from "prosemirror-schema-list"
import {
  MarkdownSerializer,
  defaultMarkdownSerializer,
  type MarkdownSerializerState,
} from "prosemirror-markdown"
import { tableNodes } from "prosemirror-tables"
import { JSDOM } from "jsdom"

import type { Diagnostic } from "@/lib/engine/types/diagnostics"
import { warning, info } from "@/lib/engine/types/diagnostics"

const mySchema = new Schema({
  nodes: addListNodes(schema.spec.nodes, "paragraph block*", "block").append(
    tableNodes({
      tableGroup: "block",
      cellContent: "block+",
      cellAttributes: {
        background: {
          default: null,
          getFromDOM(dom: HTMLElement) {
            return dom.style.backgroundColor || null
          },
          setDOMAttr(value: unknown, attrs: { style?: string }) {
            const backgroundColor = value as string | null
            if (backgroundColor) {
              attrs.style =
                (attrs.style || "") + `background-color: ${backgroundColor};`
            }
          },
        },
      },
    }),
  ),
  marks: schema.spec.marks,
})

const customMarkdownSerializer = new MarkdownSerializer(
  {
    ...defaultMarkdownSerializer.nodes,
    table(state: MarkdownSerializerState, node: ProseMirrorNode) {
      state.write("\n")
      node.forEach((row, _, rowIndex) => {
        state.render(row, node, rowIndex)
        if (rowIndex === 0) {
          state.write("|")
          row.forEach(() => {
            state.write("---|")
          })
          state.write("\n")
        }
      })
      state.write("\n")
    },
    table_row(state: MarkdownSerializerState, node: ProseMirrorNode) {
      state.write("|")
      node.forEach((cell, _, i) => {
        if (i > 0) state.write("|")
        state.write(" ")
        state.render(cell, node, i)
        state.write(" ")
      })
      state.write("|\n")
    },
    table_cell(state: MarkdownSerializerState, node: ProseMirrorNode) {
      node.forEach((paragraph) => {
        paragraph.forEach((text, _, i) => {
          state.render(text, paragraph, i)
        })
      })
    },
    table_header(state: MarkdownSerializerState, node: ProseMirrorNode) {
      state.write("**")
      node.forEach((paragraph) => {
        paragraph.forEach((text, _, i) => {
          state.render(text, paragraph, i)
        })
      })
      state.write("**")
    },
  },
  defaultMarkdownSerializer.marks,
)

const resolveRelativeUrls = (markdown: string, baseUrl: string): string => {
  try {
    const base = new URL(baseUrl)
    return markdown.replace(
      /\[([^\]]*)\]\(([^)]+)\)/g,
      (match, label: string, href: string) => {
        if (
          href.startsWith("#") ||
          href.startsWith("mailto:") ||
          href.startsWith("data:") ||
          /^[a-z][a-z0-9+.-]*:/i.test(href)
        ) {
          return match
        }
        try {
          const absolute = new URL(href, base).toString()
          return `[${label}](${absolute})`
        } catch {
          return match
        }
      },
    )
  } catch {
    return markdown
  }
}

export type HtmlToMarkdownResult = {
  markdown: string
  diagnostics: Diagnostic[]
}

export const convertHtmlToMarkdown = (
  html: string,
  baseUrl?: string,
): HtmlToMarkdownResult => {
  const diagnostics: Diagnostic[] = []
  try {
    const wrapped = `<body>${html}</body>`
    const dom = new JSDOM(wrapped, baseUrl ? { url: baseUrl } : undefined)
    const body = dom.window.document.body
    const domParser = DOMParser.fromSchema(mySchema)
    const prosemirrorDoc = domParser.parse(body as unknown as HTMLElement)
    let markdown = customMarkdownSerializer.serialize(prosemirrorDoc)

    if (baseUrl) {
      const before = markdown
      markdown = resolveRelativeUrls(markdown, baseUrl)
      if (markdown !== before) {
        diagnostics.push(
          info(
            "html_to_md.relative_urls",
            "Resolved relative links against baseUrl",
          ),
        )
      }
    }

    diagnostics.push(
      info("html_to_md.ok", `Converted HTML (${html.length} chars) to Markdown`),
    )
    return { markdown, diagnostics }
  } catch (err) {
    diagnostics.push(
      warning(
        "html_to_md.failed",
        err instanceof Error ? err.message : String(err),
      ),
    )
    // Morph: strip tags as fallback rather than hard fail
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
    return { markdown: stripped, diagnostics }
  }
}
