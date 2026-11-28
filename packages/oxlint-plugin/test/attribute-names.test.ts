import { describe, expect, it } from "vitest"
import { lint } from "./lint.ts"

describe("datastar-kit/attribute-names", () => {
  it("reports misspelled ARIA and Datastar names, and names Datastar would misread", async () => {
    const reports = await lint("attribute-names", "attribute-typos.tsx")
    expect(reports.slice(0, 3)).toEqual([
      '8: Unknown ARIA attribute "aria-labl". Did you mean "aria-label"?',
      '9: Unknown ARIA attribute "aria-zzzzz".',
      '10: Unknown Datastar attribute "data-shwo". Did you mean "data-show"?'
    ])
    expect(reports[3]).toMatch(/^11: data-on-click: /)
    expect(reports.slice(4)).toEqual([
      '12: Unknown Datastar attribute "data-shwo". Did you mean "data-show"?'
    ])
  })

  it("accepts Datastar names with keys, custom data attributes and component props", async () => {
    expect(await lint("attribute-names", "attribute-clean.tsx")).toEqual([])
  })
})
