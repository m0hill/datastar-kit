import { describe, expect, it } from "vitest"
import { ref, SignalNameError, state } from "../src/index.js"
import type { Signal } from "../src/index.js"

if (false) {
  const countRef = state("counter", { count: 0 }).refs.count
  // @ts-expect-error Numeric state refs are not string signals.
  const stringRef: Signal<string> = countRef
  void stringRef
}

describe("ref(...) names", () => {
  it("rejects names Datastar would case-convert or fail to address predictably", () => {
    expect(() => ref("first-name", "input")).toThrow(SignalNameError)
    expect(() => ref("form.email", "input")).toThrow(SignalNameError)
  })
})
