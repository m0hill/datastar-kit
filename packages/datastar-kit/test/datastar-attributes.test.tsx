import { describe, expect, it } from "vitest"
import { state } from "../src/index.js"
import { signal } from "./expr.js"
import { HtmlNameError, renderToString } from "../src/html.js"
import { jsx } from "../src/jsx-runtime.js"

// Datastar behavior is checked against the real runtime in test/browser. This file covers what the
// browser suite cannot observe: server-side rejection, and attributes that only exist in
// Datastar Pro, which the vendored open-source bundle does not include.
const renderAttribute = (name: string, value: unknown): string =>
  renderToString(jsx("div", { [name]: value }))

describe("Datastar attribute rendering", () => {
  // Which attributes are presence attributes is checked against their types in
  // boolean-attribute-drift.typecheck.ts; this covers the keyed form, which the types cannot list.
  it("renders a keyed presence attribute bare when true and leaves it out when false", () => {
    expect(renderAttribute("data-persist:profile", true)).toBe("<div data-persist:profile></div>")
    expect(renderAttribute("data-persist:profile", false)).toBe("<div></div>")
  })

  it("serializes structured values on custom data attributes for app plugins", () => {
    expect(renderAttribute("data-tooltip", { text: "Hi", at: signal("anchor") })).toBe(
      '<div data-tooltip="{&quot;text&quot;: &quot;Hi&quot;, &quot;at&quot;: $anchor}"></div>'
    )
  })

  it("rejects expressions and objects on non-data attributes", () => {
    expect(() => jsx("output", { id: signal<number>("count") })).toThrow(
      'Unsupported prop value for "id"'
    )
  })
})

describe("data-signals with states", () => {
  const signup = state("signup", { email: "", errors: { email: "" } })

  it("rejects two states with the same name, which would share signals", () => {
    const otherSignup = state("signup", { name: "" })

    expect(() => renderToString(<main data-signals={[signup, otherSignup]} />)).toThrow(
      'data-signals received two states named "signup"'
    )
  })

  it("rejects plain objects from untyped callers, naming the fix", () => {
    expect(() => renderAttribute("data-signals", { count: 0 })).toThrow(
      'state("ui", { open: false })'
    )
  })
})

describe("data-preserve-attr", () => {
  it("keeps a space-separated list of attribute names as text", () => {
    expect(renderToString(<details data-preserve-attr="open class" />)).toBe(
      '<details data-preserve-attr="open class"></details>'
    )
  })

  it("rejects an invalid name even when it follows a valid one", () => {
    expect(() => renderAttribute("data-preserve-attr", "open bad=name")).toThrow(HtmlNameError)
  })
})
