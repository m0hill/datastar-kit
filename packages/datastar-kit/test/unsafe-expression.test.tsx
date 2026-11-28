import { describe, expect, it } from "vitest"
import { DatastarAttributeError, mod, renderToString, unsafeExpression } from "../src/index.js"
import { jsx as runtimeJsx } from "../src/jsx-runtime.js"

describe("unsafeExpression", () => {
  it("renders its source as written, on any attribute and with modifiers", () => {
    expect(
      renderToString(
        <canvas
          data-init={unsafeExpression("@drawChart(el)")}
          data-show={unsafeExpression("$chart.ready")}
          data-on:resize={mod(unsafeExpression("@drawChart(el)"), { window: true })}
        />
      )
    ).toBe(
      '<canvas data-init="@drawChart(el)" data-show="$chart.ready" data-on:resize__window="@drawChart(el)"></canvas>'
    )
  })
})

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

  it("rejects keyed forms that create a signal with no typed ref", () => {
    expect(name("data-bind:first-name")).toThrow("data-bind={state.refs.firstName}")
    expect(name("data-signals:count")).toThrow('state("ui", { count: ... })')
    expect(name("data-indicator:saving")).toThrow("data-indicator={request.refs.saving}")
    expect(name("data-ref:panel")).toThrow('ref("panel", "<tag>")')
  })

  it("rejects data-computed in every form, whose signals no typed ref reads", () => {
    expect(name("data-computed")).toThrow("Derive the value where it is read")
    expect(name("data-computed:double")).toThrow("Derive the value where it is read")
  })

  it("leaves Datastar's own longer names and custom attributes alone", () => {
    expect(name("data-on-intersect")).not.toThrow()
    expect(name("data-testid")).not.toThrow()
  })
})
