import { describe, expect, it } from "vitest"
import { SignalNameError, state } from "../src/ds/index.js"
import * as reply from "../src/reply.js"

if (false) {
  const form = state("form", { name: "", subscribed: false, errors: { name: "", email: "" } })
  // @ts-expect-error A state is not a signal payload; send form.patch(...) or form.reset(...).
  reply.signals(form)
  // @ts-expect-error Neither is a state with other starting values.
  reply.signals(form.from({ name: "Ada" }))
  // @ts-expect-error Unknown top-level signal key.
  form.patch({ missing: "" })
  // @ts-expect-error Unknown nested signal key.
  form.patch({ errors: { missing: "" } })
  // @ts-expect-error Signal patch value must match the default value type.
  form.patch({ subscribed: "yes" })
  // @ts-expect-error Reset overrides are checked like signal patches.
  form.reset({ errors: { email: false } })
  // @ts-expect-error Nested object refs are not signal refs themselves.
  form.refs.errors.toDatastarExpression()

  // Singleton literal defaults widen, but explicit unions stay narrow.
  type ViewDefaults = {
    readonly attempt: 0
    readonly name: ""
    readonly status: "idle" | "saving"
    readonly tags: readonly ("admin" | "editor")[]
  }
  const defaults: ViewDefaults = { attempt: 0, name: "", status: "idle", tags: ["admin"] }
  const view = state("view", defaults)
  view.patch({ attempt: 1 })
  view.patch({ name: "Ada" })
  view.patch({ status: "saving" })
  view.patch({ tags: ["editor"] })
  // @ts-expect-error Explicit string unions stay narrow.
  view.patch({ status: "done" })
  // @ts-expect-error Explicit array item unions stay narrow.
  view.patch({ tags: ["guest"] })

  // An explicit type argument types a field that its default cannot, such as an empty array.
  const filters = state<{ tags: string[] }, "filters">("filters", { tags: [] })
  filters.patch({ tags: ["admin"] })
  // @ts-expect-error The explicit field type is enforced.
  filters.patch({ tags: [1] })
}

describe("state helpers", () => {
  it("does not retain mutable references to caller-owned defaults", () => {
    const defaults = { profile: { name: "Ada" }, tags: ["admin"] }
    const model = state("model", defaults)

    defaults.profile.name = "Grace"
    defaults.tags.push("editor")

    expect(model.reset()).toEqual({ model: { profile: { name: "Ada" }, tags: ["admin"] } })
  })

  it("returns cloned patch and reset payloads", () => {
    const form = state("form", { name: "", errors: { name: "" } })
    const patchInput = { errors: { name: "Enter your name" } }

    const patch = form.patch(patchInput)
    patchInput.errors.name = "Changed after patch"

    expect(patch).toEqual({ form: { errors: { name: "Enter your name" } } })

    const reset = form.reset()
    const nextReset = form.reset()

    expect(nextReset).toEqual(reset)
    expect(nextReset).not.toBe(reset)
    expect(nextReset.form).not.toBe(reset.form)
  })

  it("keeps every signal of a state under the state's name", () => {
    const form = state("form", { name: "", errors: { name: "" } })

    expect(form.name).toBe("form")
    expect(form.refs.name.toDatastarExpression()).toBe("$form.name")
    expect(form.refs.errors.name.toDatastarExpression()).toBe("$form.errors.name")
  })

  it("allows null patches to remove signals", () => {
    const form = state("form", { name: "", errors: { name: "", email: "" } })

    expect(form.patch({ name: null, errors: { email: null } })).toEqual({
      form: { name: null, errors: { email: null } }
    })
    expect(form.reset({ errors: null })).toEqual({ form: { name: "", errors: null } })
  })

  it("resets defaults with optional nested overrides", () => {
    const form = state("form", { name: "", email: "", errors: { name: "", email: "" } })

    expect(form.reset()).toEqual({
      form: { name: "", email: "", errors: { name: "", email: "" } }
    })
    expect(form.reset({ errors: { email: "Enter a valid email" } })).toEqual({
      form: { name: "", email: "", errors: { name: "", email: "Enter a valid email" } }
    })
  })

  it("replaces arrays in reset overrides instead of merging them", () => {
    const filters = state("filters", { tags: ["admin", "editor"], sort: { by: "name" } })

    expect(filters.reset({ tags: ["guest"] })).toEqual({
      filters: { tags: ["guest"], sort: { by: "name" } }
    })
  })

  it("throws early for invalid state names and keys", () => {
    expect(() => state("bad-name", {})).toThrow(SignalNameError)
    expect(() => state("page.form", {})).toThrow(SignalNameError)
    expect(() => state("form", { "bad-key": "" })).toThrow(SignalNameError)
    expect(() => state("form", { "bad-key": {} })).toThrow(SignalNameError)
    expect(() => state("form", { "errors.name": "" })).toThrow(SignalNameError)
    expect(() => state("form", { errors: { "field.email": "" } })).toThrow(SignalNameError)
  })
})
