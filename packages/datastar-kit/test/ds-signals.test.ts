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

if (false) {
  const form = state("form", { title: "", open: false })
  const input = ref("box", "input")
  // @ts-expect-error A title holds a string.
  form.refs.title.set(1)
  // @ts-expect-error Only a boolean signal can be toggled.
  form.refs.title.toggle()
  // @ts-expect-error data-ref sets an element ref, so it has no set.
  input.set(null)
}

describe("set and toggle", () => {
  it("write one signal as a Datastar assignment", () => {
    const form = state("form", { title: "", open: false })

    expect(form.refs.title.set('say "hi"').toDatastarExpression()).toBe(
      '$form.title = "say \\"hi\\""'
    )
    expect(form.refs.open.toggle().toDatastarExpression()).toBe("$form.open = !$form.open")
  })
})
