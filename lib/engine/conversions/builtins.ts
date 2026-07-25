/**
 * Built-in Blender-style direct conversions for foundation + web types.
 * Prefer morphing with diagnostics over hard rejection when a registered path exists.
 */
import { registerConversion } from "@/lib/engine/conversions/registry"
import { socketType } from "@/lib/engine/types/sockets"
import { typedValue } from "@/lib/engine/types/typed-value"
import { warning, info } from "@/lib/engine/types/diagnostics"
import { csvEscape } from "@/lib/workflow/serialize-records"

let registered = false

const trimText = (value: unknown): string => String(value ?? "").trim()

const isValidUrl = (value: string): boolean => {
  try {
    const u = new URL(value)
    return u.protocol === "http:" || u.protocol === "https:"
  } catch {
    return false
  }
}

export const registerBuiltinConversions = (): void => {
  if (registered) return
  registered = true

  // URL → text (subtype / lossless)
  registerConversion({
    from: socketType("url"),
    to: socketType("text"),
    label: "URL → Text",
    priority: 10,
    convert: (input) => ({
      value: typedValue(socketType("text"), String(input.value)),
      diagnostics: [info("conversion.url_to_text", "URL projected as text")],
    }),
  })

  // text → URL (validate; filter invalid when list-lifted via scalar)
  registerConversion({
    from: socketType("url", "list"),
    to: socketType("text", "list"),
    label: "List<URL> → List<Text>",
    priority: 10,
    convert: (input) => {
      const items = Array.isArray(input.value) ? input.value.map(String) : []
      return {
        value: typedValue(socketType("text", "list"), items),
        diagnostics: [],
      }
    },
  })

  registerConversion({
    from: socketType("text"),
    to: socketType("url"),
    label: "Text → URL",
    lossy: true,
    priority: 20,
    convert: (input) => {
      const raw = trimText(input.value)
      if (!isValidUrl(raw)) {
        return {
          value: typedValue(socketType("url"), "https://invalid.local/"),
          diagnostics: [
            warning(
              "conversion.text_to_url_invalid",
              `Text is not a valid http(s) URL: ${JSON.stringify(raw)}`,
            ),
          ],
        }
      }
      return {
        value: typedValue(socketType("url"), raw),
        diagnostics: [],
      }
    },
  })

  // markdown ↔ text
  registerConversion({
    from: socketType("markdown"),
    to: socketType("text"),
    label: "Markdown → Text",
    lossy: true,
    priority: 20,
    convert: (input) => ({
      value: typedValue(socketType("text"), String(input.value)),
      diagnostics: [
        warning(
          "conversion.md_to_text",
          "Markdown projected as plain text (formatting lost)",
        ),
      ],
    }),
  })

  registerConversion({
    from: socketType("text"),
    to: socketType("markdown"),
    label: "Text → Markdown",
    priority: 30,
    convert: (input) => ({
      value: typedValue(socketType("markdown"), String(input.value)),
      diagnostics: [
        info("conversion.text_to_md", "Text wrapped as Markdown"),
      ],
    }),
  })

  // text → html / csv (wrap morph — treat plain text as that format)
  registerConversion({
    from: socketType("text"),
    to: socketType("html"),
    label: "Text → HTML",
    priority: 30,
    convert: (input) => ({
      value: typedValue(socketType("html"), String(input.value)),
      diagnostics: [
        info("conversion.text_to_html", "Text wrapped as HTML fragment"),
      ],
    }),
  })

  registerConversion({
    from: socketType("text"),
    to: socketType("csv"),
    label: "Text → CSV",
    priority: 30,
    convert: (input) => ({
      value: typedValue(socketType("csv"), String(input.value)),
      diagnostics: [info("conversion.text_to_csv", "Text wrapped as CSV")],
    }),
  })

  // html → text (strip tags roughly)
  registerConversion({
    from: socketType("html"),
    to: socketType("text"),
    label: "HTML → Text",
    lossy: true,
    priority: 20,
    convert: (input) => {
      const stripped = String(input.value)
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
      return {
        value: typedValue(socketType("text"), stripped),
        diagnostics: [
          warning(
            "conversion.html_to_text",
            "HTML tags stripped to plain text",
          ),
        ],
      }
    },
  })

  // html → markdown: thin client-safe morph for edge compatibility.
  // Quality conversion lives in the html-to-markdown node (clipboardToMarkdown pipeline).
  registerConversion({
    from: socketType("html"),
    to: socketType("markdown"),
    label: "HTML → Markdown (basic)",
    lossy: true,
    priority: 40,
    convert: (input) => {
      const stripped = String(input.value ?? "")
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/p>/gi, "\n\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .trim()
      return {
        value: typedValue(socketType("markdown"), stripped),
        diagnostics: [
          warning(
            "conversion.html_to_md_basic",
            "Basic HTML→Markdown morph; prefer html-to-markdown node for structure",
          ),
        ],
      }
    },
  })

  // json ↔ text
  registerConversion({
    from: socketType("json"),
    to: socketType("text"),
    label: "JSON → Text",
    priority: 20,
    convert: (input) => ({
      value: typedValue(
        socketType("text"),
        typeof input.value === "string"
          ? input.value
          : JSON.stringify(input.value, null, 2),
      ),
      diagnostics: [],
    }),
  })

  registerConversion({
    from: socketType("text"),
    to: socketType("json"),
    label: "Text → JSON",
    lossy: true,
    priority: 20,
    convert: (input) => {
      const raw = String(input.value).trim()
      try {
        return {
          value: typedValue(socketType("json"), JSON.parse(raw)),
          diagnostics: [],
        }
      } catch (err) {
        return {
          value: typedValue(socketType("json"), raw),
          diagnostics: [
            warning(
              "conversion.text_to_json_failed",
              `JSON parse failed: ${err instanceof Error ? err.message : String(err)}`,
            ),
          ],
        }
      }
    },
  })

  // record → json
  registerConversion({
    from: socketType("record"),
    to: socketType("json"),
    label: "Record → JSON",
    priority: 10,
    convert: (input) => ({
      value: typedValue(socketType("json"), input.value),
      diagnostics: [],
    }),
  })

  registerConversion({
    from: socketType("record", "list"),
    to: socketType("json"),
    label: "List<Record> → JSON",
    priority: 10,
    convert: (input) => ({
      value: typedValue(socketType("json"), input.value),
      diagnostics: [],
    }),
  })

  // record list → csv text
  registerConversion({
    from: socketType("record", "list"),
    to: socketType("csv"),
    label: "List<Record> → CSV",
    priority: 20,
    convert: (input) => {
      const records = Array.isArray(input.value) ? input.value : []
      const objects = records.filter(
        (r): r is Record<string, unknown> =>
          typeof r === "object" && r !== null && !Array.isArray(r),
      )
      const headerSet = new Set<string>()
      for (const object of objects) {
        for (const key of Object.keys(object)) headerSet.add(key)
      }
      const headers = [...headerSet]
      const lines = [headers.map(csvEscape).join(",")]
      for (const object of objects) {
        lines.push(headers.map((h) => csvEscape(object[h])).join(","))
      }
      return {
        value: typedValue(socketType("csv"), lines.join("\n")),
        diagnostics: [
          info(
            "conversion.records_to_csv",
            `Serialized ${objects.length} records to CSV`,
          ),
        ],
      }
    },
  })

  // csv → text
  registerConversion({
    from: socketType("csv"),
    to: socketType("text"),
    label: "CSV → Text",
    priority: 10,
    convert: (input) => ({
      value: typedValue(socketType("text"), String(input.value)),
      diagnostics: [],
    }),
  })

  // number ↔ text
  registerConversion({
    from: socketType("number"),
    to: socketType("text"),
    label: "Number → Text",
    priority: 10,
    convert: (input) => ({
      value: typedValue(socketType("text"), String(input.value)),
      diagnostics: [],
    }),
  })

  registerConversion({
    from: socketType("text"),
    to: socketType("number"),
    label: "Text → Number",
    lossy: true,
    priority: 20,
    convert: (input) => {
      const n = Number(String(input.value).trim())
      if (Number.isNaN(n)) {
        return {
          value: typedValue(socketType("number"), 0),
          diagnostics: [
            warning(
              "conversion.text_to_number_invalid",
              `Could not parse number from ${JSON.stringify(input.value)}`,
            ),
          ],
        }
      }
      return {
        value: typedValue(socketType("number"), n),
        diagnostics: [],
      }
    },
  })

  // boolean ↔ text
  registerConversion({
    from: socketType("boolean"),
    to: socketType("text"),
    label: "Boolean → Text",
    priority: 10,
    convert: (input) => ({
      value: typedValue(socketType("text"), input.value ? "true" : "false"),
      diagnostics: [],
    }),
  })

  registerConversion({
    from: socketType("text"),
    to: socketType("boolean"),
    label: "Text → Boolean",
    lossy: true,
    priority: 20,
    convert: (input) => {
      const raw = String(input.value).trim().toLowerCase()
      const truthy = ["true", "1", "yes", "y", "on"]
      const falsy = ["false", "0", "no", "n", "off", ""]
      if (truthy.includes(raw)) {
        return {
          value: typedValue(socketType("boolean"), true),
          diagnostics: [],
        }
      }
      if (falsy.includes(raw)) {
        return {
          value: typedValue(socketType("boolean"), false),
          diagnostics: [],
        }
      }
      return {
        value: typedValue(socketType("boolean"), Boolean(raw)),
        diagnostics: [
          warning(
            "conversion.text_to_boolean_coerced",
            `Coerced ${JSON.stringify(input.value)} to boolean`,
          ),
        ],
      }
    },
  })

  // number → boolean (Blender-like > 0)
  registerConversion({
    from: socketType("number"),
    to: socketType("boolean"),
    label: "Number → Boolean",
    lossy: true,
    priority: 20,
    convert: (input) => ({
      value: typedValue(socketType("boolean"), Number(input.value) > 0),
      diagnostics: [
        info("conversion.number_to_boolean", "Number > 0 ⇒ true"),
      ],
    }),
  })

  registerConversion({
    from: socketType("boolean"),
    to: socketType("number"),
    label: "Boolean → Number",
    priority: 20,
    convert: (input) => ({
      value: typedValue(socketType("number"), input.value ? 1 : 0),
      diagnostics: [],
    }),
  })
}
