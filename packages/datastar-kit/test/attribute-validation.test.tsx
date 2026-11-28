import { describe, expect, it } from "vitest"
import { DatastarAttributeError, renderToString } from "../src/index.js"
import { jsx as runtimeJsx } from "../src/jsx-runtime.js"

describe("plain strings on Datastar attributes", () => {
  // Untyped callers, such as plain JavaScript or a cast, still reach the renderer.
  const render = (name: string, value: unknown) => () =>
    renderToString(runtimeJsx("div", { [name]: value }))

  it("throws where Datastar would run the string or read it as a signal name", () => {
    expect(render("data-on:click", "$count++")).toThrow(DatastarAttributeError)
    expect(render("data-show", "$open")).toThrow(
      "data-show: Datastar would run this string as unchecked code"
    )
    expect(render("data-bind", "email")).toThrow("Pass a state ref")
    expect(render("data-persist", "^form")).toThrow("Pass true, a state, or a filter")
  })

  it("keeps strings that are plain text, and custom data attributes", () => {
    expect(render("data-preserve-attr", "open")()).toBe('<div data-preserve-attr="open"></div>')
    expect(render("data-testid", "row")()).toBe('<div data-testid="row"></div>')
  })
})

describe("Datastar attribute names", () => {
  const name = (attribute: string) => () => renderToString(runtimeJsx("div", { [attribute]: true }))

  it("names the fix for old syntax Datastar now ignores", () => {
    expect(name("data-on-click")).toThrow("Write the key after a colon: data-on:click")
    expect(name("data-show__delay")).toThrow("write modifiers with mod(value, { ... })")
    expect(name("data-on:Click")).toThrow("Write the key in lowercase kebab-case")
    expect(name("data-attr:data-show")).toThrow("Write data-show on the element directly")
  })

  it("rejects modifiers written after a dot and keys on attributes that take none", () => {
    expect(name("data-on:click.prevent")).toThrow("not after a dot")
    expect(name("data-show:open")).toThrow("data-show takes no key")
  })

  it("rejects a keyed form that creates a signal with no typed ref", () => {
    expect(name("data-bind:first-name")).toThrow("data-bind={state.refs.firstName}")
  })

  it("rejects data-computed, whose signals no typed ref reads", () => {
    expect(name("data-computed")).toThrow("Derive the value where it is read")
  })

  it("leaves Datastar's own longer names alone", () => {
    expect(name("data-on-intersect")).not.toThrow()
  })
})
