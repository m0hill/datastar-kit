import { describe, expect, it } from "vitest"
import { client, ClientFunctionError, h, renderToString } from "../src/index.js"

// Source a bundler may produce, written out so the test does not depend on this file's build.
// SAFETY: every source passed here is an arrow function expression.
const compiled = (source: string) => Function(`return ${source}`)() as () => string

describe("client(...) rendering", () => {
  it("rejects functions whose source cannot run in the browser", () => {
    // A method shorthand has no standalone source.
    const methods = { run(this: void) {} }
    expect(() => client(methods.run)).toThrow(ClientFunctionError)
    // A bound function's source is "[native code]".
    expect(() => client((() => {}).bind(null))).toThrow("bound or built-in")
    // Helpers a bundler or coverage tool adds exist only in the server bundle.
    for (const helper of ["__spreadValues({}, a)", "_ts_decorate([])", "cov_1x2().s[0]++"]) {
      expect(() => client(compiled(`(a) => { ${helper} }`))).toThrow("helper code")
    }
  })

  it("accepts esbuild's __name, which the browser function defines itself", () => {
    expect(() =>
      client(compiled(`() => { const f = __name(function named() {}, "named"); f() }`))
    ).not.toThrow()
  })
})

// The element with a function written as `source` on a statement or a value attribute.
const rendered = (attribute: "data-on:click" | "data-text", source: string, args = {}) => {
  const fn = client(compiled(source), args)
  return renderToString(
    attribute === "data-text" ? h.span({ "data-text": fn }) : h.span({ "data-on:click": fn })
  )
}

describe("client(...) in the attribute", () => {
  it("holds only the body when Datastar already names what the function destructures", () => {
    expect(rendered("data-on:click", "({ el }) => el.focus()")).toBe(
      '<span data-on:click="el.focus()"></span>'
    )
    expect(rendered("data-text", "({ el }) => el.id")).toBe('<span data-text="el.id"></span>')
  })

  it("rejects a value function whose own immediately called function Datastar would split", () => {
    expect(() =>
      rendered("data-text", "({ el }) => { const n = (() => { return 1 })(); return el.id + n }")
    ).toThrow(ClientFunctionError)
  })
})
