import { describe, expect, it } from "vitest"
import { get, SignalNameError, state, unsafeExpression } from "../src/ds/index.js"
import { js, signal } from "./expr.js"
import type { Expr, Signal } from "../src/ds/index.js"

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

describe("Datastar signal refs", () => {
  it("accepts normal, nested, and local signal names", () => {
    const form = signal<{ email: string }, "form">("form")

    expect(signal<number, "count">("count").toDatastarExpression()).toBe("$count")
    expect(signal<string, "form.email">("form.email").toDatastarExpression()).toBe("$form.email")
    expect(signal<boolean, "_fetching">("_fetching").toDatastarExpression()).toBe("$_fetching")
    expect(form.path("email").toDatastarExpression()).toBe("$form.email")
  })

  it("rejects names Datastar would case-convert or fail to address predictably", () => {
    expect(() => signal<unknown, "first-name">("first-name")).toThrow(SignalNameError)
    expect(() => signal<unknown, "1count">("1count")).toThrow(SignalNameError)
    expect(() => signal<unknown, "form..email">("form..email")).toThrow(SignalNameError)
    expect(() => signal<unknown, "">("")).toThrow(SignalNameError)
  })

  it("throws early for invalid nested paths", () => {
    const form = signal<{ email: string }, "form">("form")

    // @ts-expect-error bad-key is not a key of the signal value
    expect(() => form.path("bad-key")).toThrow(SignalNameError)
  })
})
