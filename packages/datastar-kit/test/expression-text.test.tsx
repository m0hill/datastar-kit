import { describe, expect, it } from "vitest"
import { ExpressionTextError, state } from "../src/ds/index.js"
import { toJs } from "../src/ds/expression.js"
import { renderToString } from "../src/html.js"

const dialog = state("dialog", { open: false, title: "" })

describe("expressions turned into text", () => {
  it("throws instead of showing an expression's source", () => {
    // @ts-expect-error An expression is not a child.
    expect(() => renderToString(<p>{dialog.refs.title}</p>)).toThrow(ExpressionTextError)
    expect(() => ["Title: ", dialog.refs.title].join("")).toThrow("data-text")
    expect(() => String(dialog.refs.open)).toThrow(ExpressionTextError)
  })
})

describe("values with no faithful source", () => {
  it("throws instead of rendering null or {}", () => {
    expect(() => toJs(Number.NaN)).toThrow("Cannot serialize NaN")
    expect(() => toJs({ limit: Infinity })).toThrow("Cannot serialize Infinity")
    expect(() => toJs({ at: new Date(0) })).toThrow("Cannot serialize a Date")
    expect(() => toJs(new Map())).toThrow("Cannot serialize a Map")
  })

  it("names the fix for a state passed where a ref belongs", () => {
    expect(() => toJs(() => 1)).toThrow("pass one of its refs instead")
  })

  it("still serializes plain data", () => {
    expect(toJs({ at: 0, tags: ["a"], none: null, proto: Object.create(null) })).toBe(
      '{"at": 0, "tags": ["a"], "none": null, "proto": {}}'
    )
  })
})
