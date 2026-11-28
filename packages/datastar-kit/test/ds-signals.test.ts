import { describe, expect, it } from "vitest"
import { get, ref, SignalNameError, state, unsafeExpression } from "../src/index.js"
import { signal } from "./expr.js"
import type { Expr, Signal } from "../src/index.js"

if (false) {
  const count = signal<number>("count")
  const numericExpression = unsafeExpression<number>("$count")
  const countRef = state("counter", { count: 0 }).refs.count

  // @ts-expect-error A numeric signal is not a boolean signal.
  const booleanSignal: Signal<boolean> = count
  // @ts-expect-error A numeric signal is not a boolean expression.
  const booleanExpression: Expr<boolean> = count
  // @ts-expect-error A numeric expression is not a boolean expression.
  const booleanRawExpression: Expr<boolean> = numericExpression
  // @ts-expect-error Fetch action URLs are strings; build a dynamic URL inside client(...).
  get(count)
  // @ts-expect-error Numeric state refs are not string signals.
  const stringRef: Signal<string> = countRef

  void booleanSignal
  void booleanExpression
  void booleanRawExpression
  void stringRef
}

describe("ref(...) names", () => {
  it("rejects names Datastar would case-convert or fail to address predictably", () => {
    expect(() => ref("first-name", "input")).toThrow(SignalNameError)
    expect(() => ref("1count", "input")).toThrow(SignalNameError)
    expect(() => ref("", "input")).toThrow(SignalNameError)
    expect(() => ref("form.email", "input")).toThrow(SignalNameError)
  })
})
