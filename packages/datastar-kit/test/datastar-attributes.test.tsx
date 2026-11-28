import { describe, expect, it } from "vitest"
import { mod, preserve, state } from "../src/ds/index.js"
import { signal } from "./expr.js"
import { HtmlNameError, renderToString } from "../src/html.js"
import { jsx as runtimeJsx } from "../src/jsx-runtime.js"

// Datastar behavior is checked against the real runtime in test/browser. This file covers what the
// browser suite cannot observe: server-side rejection, and attributes that only exist in
// Datastar Pro, which the vendored open-source bundle does not include.
const renderAttribute = (name: string, value: unknown): string =>
  renderToString(runtimeJsx("div", { [name]: value }))

describe("Datastar attribute rendering", () => {
  it.each([
    "data-ignore-morph",
    "data-persist",
    "data-persist:profile",
    "data-query-string",
    "data-scope-children",
    "data-scroll-into-view"
  ])("renders the Pro attribute %s as a presence attribute", (name) => {
    expect(renderAttribute(name, true)).toBe(`<div ${name}></div>`)
    expect(renderAttribute(name, false)).toBe("<div></div>")
  })

  it("serializes structured values on custom data attributes for app plugins", () => {
    expect(renderAttribute("data-tooltip", { text: "Hi", at: signal("anchor") })).toBe(
      '<div data-tooltip="{&quot;text&quot;: &quot;Hi&quot;, &quot;at&quot;: $anchor}"></div>'
    )
  })

  it("rejects expressions and objects on non-data attributes", () => {
    expect(() => runtimeJsx("output", { id: signal<number>("count") })).toThrow(
      'Unsupported prop value for "id"'
    )
    expect(() => runtimeJsx("div", { title: { text: "Hi" } })).toThrow(
      'Unsupported prop value for "title"'
    )
  })
})

describe("data-signals with states", () => {
  const signup = state("signup", { email: "", errors: { email: "" } })
  const search = state("search", { query: "" })

  it("sets a state's initial values under its name, only where the browser has none", () => {
    expect(renderToString(<form data-signals={signup} />)).toBe(
      `<form data-signals__ifmissing="{&quot;signup&quot;: {&quot;email&quot;: &quot;&quot;, &quot;errors&quot;: {&quot;email&quot;: &quot;&quot;}, &quot;_errors&quot;: {&quot;email&quot;: &quot;&quot;, &quot;errors&quot;: &quot;&quot;, &quot;_form&quot;: &quot;&quot;}}}"></form>`
    )
  })

  it("puts several states on one element", () => {
    expect(renderToString(<main data-signals={[signup, search]} />)).toBe(
      `<main data-signals__ifmissing="{&quot;signup&quot;: {&quot;email&quot;: &quot;&quot;, &quot;errors&quot;: {&quot;email&quot;: &quot;&quot;}, &quot;_errors&quot;: {&quot;email&quot;: &quot;&quot;, &quot;errors&quot;: &quot;&quot;, &quot;_form&quot;: &quot;&quot;}}, &quot;search&quot;: {&quot;query&quot;: &quot;&quot;, &quot;_errors&quot;: {&quot;query&quot;: &quot;&quot;, &quot;_form&quot;: &quot;&quot;}}}"></main>`
    )
  })

  it("starts a state from backend values while keeping the rest of its defaults", () => {
    expect(renderToString(<form data-signals={signup.from({ email: "ada@example.com" })} />)).toBe(
      `<form data-signals__ifmissing="{&quot;signup&quot;: {&quot;email&quot;: &quot;ada@example.com&quot;, &quot;errors&quot;: {&quot;email&quot;: &quot;&quot;}, &quot;_errors&quot;: {&quot;email&quot;: &quot;&quot;, &quot;errors&quot;: &quot;&quot;, &quot;_form&quot;: &quot;&quot;}}}"></form>`
    )
    expect(signup.reset()).toEqual({
      signup: { email: "", errors: { email: "" }, _errors: { email: "", errors: "", _form: "" } }
    })
  })

  it("rejects two states with the same name, which would share signals", () => {
    const otherSignup = state("signup", { name: "" })

    expect(() => renderToString(<main data-signals={[signup, otherSignup]} />)).toThrow(
      'data-signals received two states named "signup"'
    )
  })

  it("rejects plain objects and modifiers from untyped callers, naming the fix", () => {
    expect(() => renderAttribute("data-signals", { count: 0 })).toThrow(
      'state("ui", { open: false })'
    )
    expect(() => renderAttribute("data-signals", mod(signup, { case: "camel" }))).toThrow(
      "takes no modifiers"
    )
  })
})

describe("preserve", () => {
  it("joins attribute names for data-preserve-attr", () => {
    expect(preserve("open", "class")).toBe("open class")
  })

  it("rejects names that would corrupt the attribute list", () => {
    expect(() => preserve("open", "bad name")).toThrow(HtmlNameError)
    expect(() => preserve("data-ok", "bad=attr")).toThrow(HtmlNameError)
  })
})
