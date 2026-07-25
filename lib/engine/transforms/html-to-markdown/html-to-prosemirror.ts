import {
  DOMParser,
  Schema,
  Node as ProseMirrorNode,
  type DOMOutputSpec,
  type MarkSpec,
  type NodeSpec,
} from "prosemirror-model"
import { schema } from "prosemirror-schema-basic"
import { addListNodes } from "prosemirror-schema-list"
import {
  MarkdownSerializer,
  defaultMarkdownSerializer,
  type MarkdownSerializerState,
} from "prosemirror-markdown"
import { tableNodes } from "prosemirror-tables"
import {
  resolveConversionOptions,
  type ConversionOptions,
} from "./conversion-options"
import {
  buildSourceNote,
  sanitizeSelection,
  type PageContext,
  type SanitizeReport,
} from "./selection-sanitizer"
import { applyGithubExtrasFallbacks } from "./github-extras-fallbacks"

export type ConversionContext = PageContext & {
  imageSizes?: Map<HTMLImageElement, { width: number; height: number }>
  options?: ConversionOptions
}

export type ConversionResult = {
  markdown: string
  report: SanitizeReport
}

const strikethroughMark: MarkSpec = {
  parseDOM: [{ tag: "del" }, { tag: "s" }, { tag: "strike" }],
  toDOM() {
    return ["del", 0] as DOMOutputSpec
  },
}

const getCodeBlockParams = (dom: HTMLElement): string => {
  const code = dom.querySelector("code")
  const className = code?.getAttribute("class") || ""
  const match = className.match(/(?:^|\s)language-([\w-]+)(?:\s|$)/)
  return match?.[1] || ""
}

const baseListNodes = addListNodes(
  schema.spec.nodes,
  "paragraph block*",
  "block",
)
const baseListItem = baseListNodes.get("list_item") as NodeSpec
const baseCodeBlock = baseListNodes.get("code_block") as NodeSpec

const extendedNodes = baseListNodes
  .update("list_item", {
    ...baseListItem,
    attrs: {
      checked: { default: null },
    },
    parseDOM: [
      {
        tag: "li",
        getAttrs(dom: HTMLElement) {
          const checkbox = dom.querySelector('input[type="checkbox"]')
          if (!checkbox) {
            return { checked: null }
          }
          return { checked: (checkbox as HTMLInputElement).checked }
        },
      },
    ],
  })
  .update("code_block", {
    ...baseCodeBlock,
    attrs: {
      params: { default: "" },
    },
    parseDOM: [
      {
        tag: "pre",
        preserveWhitespace: "full",
        getAttrs(dom: HTMLElement) {
          return { params: getCodeBlockParams(dom) }
        },
      },
    ],
  })
  .append(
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
              attrs.style = `${attrs.style || ""}background-color: ${backgroundColor};`
            }
          },
        },
      },
    }),
  )

const mySchema = new Schema({
  nodes: extendedNodes,
  marks: schema.spec.marks.addToEnd("strikethrough", strikethroughMark),
})

const escapeTableCellText = (value: string): string => {
  return value.replace(/\|/g, "\\|").replace(/\n+/g, " ").trim()
}

const serializeTableText = (node: ProseMirrorNode): string => {
  let output = node.text || ""

  for (const mark of node.marks) {
    if (mark.type.name === "code") {
      output = `\`${output}\``
    } else if (mark.type.name === "strong") {
      output = `**${output}**`
    } else if (mark.type.name === "em") {
      output = `*${output}*`
    } else if (mark.type.name === "link") {
      output = `[${output}](${mark.attrs.href})`
    } else if (mark.type.name === "strikethrough") {
      output = `~~${output}~~`
    }
  }

  return output
}

const serializeTableCellContent = (cell: ProseMirrorNode): string => {
  const blocks: string[] = []

  cell.forEach((block) => {
    const tokens: string[] = []
    block.descendants((node) => {
      if (node.isText) {
        tokens.push(serializeTableText(node))
      } else if (node.type.name === "image") {
        tokens.push(`![${node.attrs.alt || ""}](${node.attrs.src})`)
      } else if (node.type.name === "hard_break") {
        tokens.push("<br>")
      }
      return true
    })

    const text = tokens.join("").trim()
    if (text) {
      blocks.push(text)
    }
  })

  return escapeTableCellText(blocks.join(" <br> "))
}

const rowHasHeaderCells = (row: ProseMirrorNode): boolean => {
  let hasHeader = false
  row.forEach((cell) => {
    if (cell.type.name === "table_header") {
      hasHeader = true
    }
  })
  return hasHeader
}

const tableHasIrregularSpans = (table: ProseMirrorNode): boolean => {
  let irregular = false
  table.forEach((row) => {
    row.forEach((cell) => {
      const colspan = Number(cell.attrs.colspan || 1)
      const rowspan = Number(cell.attrs.rowspan || 1)
      if (colspan > 1 || rowspan > 1) {
        irregular = true
      }
    })
  })
  return irregular
}

const serializeTableAsList = (
  state: MarkdownSerializerState,
  table: ProseMirrorNode,
): void => {
  state.write("\n")
  table.forEach((row, _, rowIndex) => {
    const cells: string[] = []
    row.forEach((cell) => {
      const pieces: string[] = []
      cell.descendants((node) => {
        if (node.isText && node.text) {
          pieces.push(node.text)
        }
        return true
      })
      const text = escapeTableCellText(pieces.join(" "))
      if (text) {
        cells.push(text)
      }
    })
    if (cells.length > 0) {
      state.write(`- Row ${rowIndex + 1}: ${cells.join(" | ")}\n`)
    }
  })
  state.write("\n")
}

const getTaskListPrefix = (node: ProseMirrorNode, index: number): string => {
  const child = node.child(index)
  if (child.attrs.checked === true) {
    return "- [x] "
  }
  if (child.attrs.checked === false) {
    return "- [ ] "
  }
  return "- "
}

const customMarkdownSerializer = new MarkdownSerializer(
  {
    ...defaultMarkdownSerializer.nodes,
    bullet_list(state: MarkdownSerializerState, node: ProseMirrorNode) {
      state.renderList(node, "  ", (index) => getTaskListPrefix(node, index))
    },
    list_item(state: MarkdownSerializerState, node: ProseMirrorNode) {
      state.renderContent(node)
    },
    table(state: MarkdownSerializerState, node: ProseMirrorNode) {
      if (tableHasIrregularSpans(node)) {
        serializeTableAsList(state, node)
        return
      }

      state.write("\n")
      node.forEach((row, _, rowIndex) => {
        state.render(row, node, rowIndex)
        if (rowIndex === 0 && rowHasHeaderCells(row)) {
          state.write("|")
          row.forEach(() => {
            state.write(" --- |")
          })
          state.write("\n")
        }
      })
      state.write("\n")
    },
    table_row(state: MarkdownSerializerState, node: ProseMirrorNode) {
      state.write("|")
      node.forEach((cell, _, i) => {
        state.write(" ")
        state.render(cell, node, i)
        state.write(" |")
      })
      state.write("\n")
    },
    table_cell(state: MarkdownSerializerState, node: ProseMirrorNode) {
      state.write(serializeTableCellContent(node))
    },
    table_header(state: MarkdownSerializerState, node: ProseMirrorNode) {
      state.write(serializeTableCellContent(node))
    },
  },
  {
    ...defaultMarkdownSerializer.marks,
    strikethrough: {
      open: "~~",
      close: "~~",
      mixable: true,
      expelEnclosingWhitespace: true,
    },
  },
)

const hasConvertibleContent = (root: HTMLElement): boolean => {
  const text = (root.textContent || "").replace(/\s+/g, " ").trim()
  if (text.length > 0) {
    return true
  }
  return Boolean(root.querySelector("img, table, a, pre, code, ul, ol, li"))
}

/** Keep image omission placeholders readable; MarkdownSerializer escapes [ ] in plain text. */
const unescapeImagePlaceholders = (markdown: string): string => {
  return markdown.replace(/\\\[(Image \d+:[\s\S]*?)\\\]/g, "[$1]")
}

export const convertHtmlDomToMarkdown = (
  htmlDOM: HTMLElement | null,
  context?: ConversionContext,
): ConversionResult | null => {
  try {
    if (!htmlDOM || !hasConvertibleContent(htmlDOM)) {
      return null
    }

    applyGithubExtrasFallbacks(htmlDOM)

    const page: PageContext = {
      pageUrl: context?.pageUrl || "about:blank",
      pageTitle: context?.pageTitle || "",
    }
    const options = resolveConversionOptions(context?.options)

    const { root, report } = sanitizeSelection(
      htmlDOM,
      page,
      context?.imageSizes,
      options,
    )
    const domParser = DOMParser.fromSchema(mySchema)
    const prosemirrorDoc = domParser.parse(root)
    let markdownOutput = unescapeImagePlaceholders(
      customMarkdownSerializer
        .serialize(prosemirrorDoc, { tightLists: true })
        .trim(),
    )

    const sourceNote = buildSourceNote(page, report, options.sourceNoteMode)
    if (sourceNote) {
      markdownOutput = `${markdownOutput}\n\n${sourceNote}`
    }

    if (!markdownOutput) {
      return null
    }

    return {
      markdown: markdownOutput,
      report,
    }
  } catch (error) {
    console.error("Error converting HTML to Markdown:", error)
    return null
  }
}
