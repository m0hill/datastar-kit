import { describe, expect, it } from "vitest"
import { mod, unsafeExpression } from "../src/ds/index.js"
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
