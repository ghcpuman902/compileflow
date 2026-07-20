/**
 * Generate puffy (stress) fixtures on demand — avoids huge committed JSON.
 */
export const makePuffyRecords = (rowCount = 800, fieldCount = 48) => {
  const records: Record<string, unknown>[] = []
  for (let i = 0; i < rowCount; i++) {
    const row: Record<string, unknown> = {
      id: String(i),
      title: `Item ${i} — 世界 🎉`,
      url: `https://example.com/items/${i}`,
      nested: { a: i, b: ["x", "y", i] },
    }
    for (let f = 0; f < fieldCount; f++) {
      row[`field_${f}`] = f % 7 === 0 ? `val,"${i}"\n${f}` : `v-${i}-${f}`
    }
    records.push(row)
  }
  return records
}

export const makePuffyHtml = (sections = 40): string => {
  const parts: string[] = ["<article>"]
  for (let i = 0; i < sections; i++) {
    parts.push(
      `<h2>Section ${i}</h2><p>Paragraph ${i} with <a href="/p/${i}">link</a> and code <code>x=${i}</code>.</p>`,
    )
    if (i % 5 === 0) {
      parts.push(
        `<table><tr><th>K</th><th>V</th></tr><tr><td>${i}</td><td>val</td></tr></table>`,
      )
    }
  }
  parts.push("</article>")
  return parts.join("")
}

export const makePuffyUrlLines = (count = 600): string => {
  const lines: string[] = []
  for (let i = 0; i < count; i++) {
    if (i % 17 === 0) lines.push("  ")
    else if (i % 23 === 0) lines.push("not-a-url")
    else lines.push(`https://example.com/p/${i}`)
  }
  return lines.join("\n")
}
