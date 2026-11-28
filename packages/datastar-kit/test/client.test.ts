import { describe, expect, it } from "vitest"
import { client, ClientFunctionError } from "../src/ds/index.js"

// Source a bundler may produce, written out so the test does not depend on this file's build.
// SAFETY: every source passed here is an arrow function expression.
const compiled = (source: string) => Function(`return ${source}`)() as () => void

describe("client(...) rendering", () => {
  it("rejects functions whose source cannot run in the browser", () => {
    // A method shorthand has no standalone source.
    const methods = { run(this: void) {} }
    expect(() => client([], methods.run)).toThrow(ClientFunctionError)
    // A bound function's source is "[native code]".
    expect(() => client([], (() => {}).bind(null))).toThrow("bound or built-in")
    // Helpers a bundler or coverage tool adds exist only in the server bundle.
    for (const helper of [
      "__spreadValues({}, a)",
      "__objRest(a, [])",
      "_ts_decorate([])",
      "cov_1x2().s[0]++"
    ]) {
      expect(() => client([], compiled(`(a) => { ${helper} }`))).toThrow("helper code")
    }
  })

  it("accepts esbuild's __name, which the browser function defines itself", () => {
    expect(() =>
      client([], compiled(`() => { const f = __name(function named() {}, "named"); f() }`))
    ).not.toThrow()
  })
})

describe("client(...) expression", () => {
  const expression = client([], ({ post }) => post("/save")).toDatastarExpression()

  it("calls actions through Datastar's public syntax and caches under a registered symbol", () => {
    expect(expression).toContain("(url, options) => @post(url, options)")
    expect(expression).not.toContain("__action")
    expect(expression).toContain('globalThis[Symbol.for("datastar-kit.client")]')
  })

  it("names each function for browser devtools", () => {
    const code = /new Map\(\), ("[^"]*")\)/.exec(expression)?.[1]
    expect(code).toBeDefined()
    expect(decodeURIComponent(String(JSON.parse(code ?? '""')))).toMatch(
      /\n\/\/# sourceURL=datastar-kit\/client-[0-9a-z]+\.js$/
    )
  })
})
