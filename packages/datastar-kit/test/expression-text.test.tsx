import { describe, expect, it } from "vitest"
import { action, ExpressionTextError, renderToString, state } from "../src/index.js"

const dialog = state("dialog", { open: false, title: "" })

describe("expressions turned into text", () => {
  it("throws instead of showing an expression's source", () => {
    // @ts-expect-error An expression is not a child.
    expect(() => renderToString(<p>{dialog.refs.title}</p>)).toThrow(ExpressionTextError)
    expect(() => ["Title: ", dialog.refs.title].join("")).toThrow("data-text")
    expect(() => String(dialog.refs.open)).toThrow(ExpressionTextError)
  })
})

// An action argument is one place a value becomes expression source.
const toJs = (value: unknown) =>
  action("track", value).toDatastarExpression().slice("@track(".length, -1)

describe("values with no faithful source", () => {
  it("throws instead of rendering null or {}", () => {
    expect(() => toJs(Number.NaN)).toThrow("Cannot serialize NaN")
    expect(() => toJs({ limit: Infinity })).toThrow("Cannot serialize Infinity")
    expect(() => toJs({ at: new Date(0) })).toThrow("Cannot serialize a Date")
    expect(() => toJs(new Map())).toThrow("Cannot serialize a Map")
    expect(() => toJs(Symbol("id"))).toThrow("Cannot serialize a symbol")
  })

  it("names the fix for a state passed where a ref belongs", () => {
    expect(() => toJs(() => 1)).toThrow("pass one of its refs instead")
  })

  it("still serializes plain data, and bigints as bigint literals", () => {
    expect(toJs(10n)).toBe("10n")
    expect(toJs({ at: 0, tags: ["a"], none: null, proto: Object.create(null) })).toBe(
      '{"at": 0, "tags": ["a"], "none": null, "proto": {}}'
    )
  })
})
