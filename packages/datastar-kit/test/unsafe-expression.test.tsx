import { describe, expect, it } from "vitest"
import { DatastarAttributeError, mod, unsafeExpression } from "../src/ds/index.js"
import { normalizeDatastarAttribute } from "../src/ds/attribute-authoring.js"
import { renderToString } from "../src/html.js"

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
  const normalize = (name: string, value: unknown) => () => normalizeDatastarAttribute(name, value)

  it("throws where Datastar would run the string or read it as a signal name", () => {
    expect(normalize("data-on:click", "$count++")).toThrow(DatastarAttributeError)
    expect(normalize("data-show", "$open")).toThrow(
      "data-show: Datastar would run this string as unchecked code"
    )
    expect(normalize("data-bind", "email")).toThrow("Pass a state ref")
    expect(normalize("data-persist", "^form")).toThrow("Pass true, a state, or a filter")
  })

  it("keeps strings that are plain text, and custom data attributes", () => {
    expect(normalize("data-preserve-attr", "open")().value).toBe("open")
    expect(normalize("data-testid", "row")().value).toBe("row")
  })
})
