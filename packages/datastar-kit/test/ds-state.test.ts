import { describe, expect, it } from "vitest"
import {
  SignalNameError,
  state,
  type SignalState,
  type State,
  type StatePatch
} from "../src/index.js"
import * as reply from "../src/reply.js"

if (false) {
  const form = state("form", { name: "", subscribed: false, errors: { name: "", email: "" } })
  // @ts-expect-error A state is not a signal payload; send form.patch(...) or form.reset(...).
  reply.signals(form)
  // @ts-expect-error Unknown top-level signal key.
  form.patch({ missing: "" })
  // @ts-expect-error Unknown nested signal key.
  form.patch({ errors: { missing: "" } })
  // @ts-expect-error Signal patch value must match the default value type.
  form.patch({ subscribed: "yes" })
  // @ts-expect-error Nested object refs are not signal refs themselves.
  form.refs.errors.toDatastarExpression()

  // @ts-expect-error An empty state declares no fields.
  state("empty", {}).patch({ title: "Typo" })
  const account = { name: "Ada", internalId: 17 }
  // @ts-expect-error An extra column would become an undeclared browser signal.
  form.from(account)
  const overrides = { errors: { email: "", emali: "Taken" } }
  // @ts-expect-error A nested typo should also fail when another key is correct.
  form.reset(overrides)
  // @ts-expect-error Spreading a record would send its undeclared fields too.
  form.patch({ ...account, subscribed: true })

  // @ts-expect-error Explicit defaults must also match the declared fields.
  state<{ name: string }>()("profile", account)
  const people = state<{ rows: { name: string }[] }>()("people", { rows: [] })
  // @ts-expect-error Whole rows would include internalId in the browser.
  people.patch({ rows: [account] })
  people.patch({ rows: [{ name: account.name }] })

  type Category = { title: string; children: Category[] }
  const categories = state<{ roots: Category[] }>()("tree", { roots: [] })
  const root: Category = { title: "All", children: [] }
  categories.patch({ roots: [root] })
  const settings = state<{ flags: Record<string, boolean> }>()("settings", { flags: {} })
  settings.patch({ flags: { expanded: true } })

  const partial: StatePatch<{ name: string; errors: { email: string } }> = {
    errors: { email: "Taken" }
  }
  const forward = <T extends SignalState>(target: State<T>, input: StatePatch<T>) =>
    target.patch(input)
  forward(form, partial)
  form.patch(partial)
  form.reset({ ...partial, subscribed: true })
  form.from({ name: account.name })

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
  const filters = state<{ tags: string[] }>()("filters", { tags: [] })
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

    expect(model.reset()).toEqual({
      model: {
        profile: { name: "Ada" },
        tags: ["admin"],
        _errors: { profile: "", tags: "", _form: "" }
      }
    })
  })

  it("returns cloned patch and reset payloads", () => {
    const form = state("form", { name: "", errors: { name: "" } })
    const patchInput = { errors: { name: "Enter your name" } }

    const patch = form.patch(patchInput)
    patchInput.errors.name = "Changed after patch"

    expect(patch).toEqual({ form: { errors: { name: "Enter your name" } } })

    expect(form.reset().form).not.toBe(form.reset().form)
  })

  it("keeps every signal of a state under the state's name", () => {
    const form = state("form", { name: "", errors: { name: "" } })

    expect(form.refs.name.toDatastarExpression()).toBe("$form.name")
    expect(form.refs.errors.name.toDatastarExpression()).toBe("$form.errors.name")
  })

  it("takes null only for a field that declares it", () => {
    const form = state<{ name: string; due: string | null; address: { city: string } }>()("form", {
      name: "",
      due: null,
      address: { city: "" }
    })

    expect(form.patch({ due: null })).toEqual({ form: { due: null } })

    // Datastar removes a signal patched to null, which a ref typed as a string would then miss.
    // @ts-expect-error -- name is a string
    form.patch({ name: null })
    // @ts-expect-error -- address is an object
    form.from({ address: null })
    // @ts-expect-error -- city is a string
    form.reset({ address: { city: null } })
  })

  it("resets defaults with optional nested overrides", () => {
    const form = state("form", { name: "", email: "", errors: { name: "", email: "" } })

    const noErrors = { name: "", email: "", errors: "", _form: "" }
    expect(form.reset()).toEqual({
      form: { name: "", email: "", errors: { name: "", email: "" }, _errors: noErrors }
    })
    expect(form.reset({ errors: { email: "Enter a valid email" } })).toEqual({
      form: {
        name: "",
        email: "",
        errors: { name: "", email: "Enter a valid email" },
        _errors: noErrors
      }
    })
  })

  it("resets a state made with from(values) to those values", () => {
    const profile = state("profile", { name: "" })

    expect(profile.from({ name: "Ada" }).reset()).toEqual({
      profile: { name: "Ada", _errors: { name: "", _form: "" } }
    })
  })

  it("replaces arrays in reset overrides instead of merging them", () => {
    const filters = state("filters", { tags: ["admin", "editor"], sort: { by: "name" } })

    expect(filters.reset({ tags: ["guest"] })).toEqual({
      filters: { tags: ["guest"], sort: { by: "name" }, _errors: { tags: "", sort: "", _form: "" } }
    })
  })

  it("throws early for invalid state names and keys", () => {
    expect(() => state("bad-name", {})).toThrow(SignalNameError)
    expect(() => state("bad-name", {})).toThrow('Use "badName" instead.')
    expect(() => state("page.form", {})).toThrow('Use "pageForm" instead.')
    expect(() => state("form", { "bad-key": "" })).toThrow(SignalNameError)
    expect(() => state("form", { "errors.name": "" })).toThrow(SignalNameError)
    expect(() => state("form", { errors: { "field.email": "" } })).toThrow(SignalNameError)
  })

  it("holds one empty message per sent field, plus _form, on the page and after reset", () => {
    const form = state<{ name: string; tags: string[]; _draft: string }>()("form", {
      name: "",
      tags: [],
      _draft: ""
    })
    const noErrors = { name: "", tags: "", _form: "" }

    expect(form.errors.name.toDatastarExpression()).toBe("$form._errors.name")
    expect(form.errors._form.toDatastarExpression()).toBe("$form._errors._form")
    // @ts-expect-error Datastar never sends _draft, so no validator reports on it.
    void form.errors._draft
    expect(form.reset()).toEqual({ form: { name: "", tags: [], _draft: "", _errors: noErrors } })
  })

  it("gives a browser-only state no messages, since the server never reads it", () => {
    const menu = state("_menu", { open: false })

    expect(menu.reset()).toEqual({ _menu: { open: false } })
    // @ts-expect-error A browser-only state has no validation messages.
    void menu.errors.open
    // @ts-expect-error A browser-only state has no validation messages.
    expect(() => menu.invalid([])).toThrow("starts with an underscore")
  })

  it("shows the first message per field, nests issues on their top-level field, and clears", () => {
    const form = state("form", { name: "", address: { city: "" } })

    expect(
      form.invalid([
        { message: "Enter your name", path: ["name"] },
        { message: "Too short", path: [{ key: "name" }] },
        { message: "Unknown city", path: ["address", "city"] },
        { message: "Try again later" }
      ])
    ).toEqual({
      form: {
        _errors: { name: "Enter your name", address: "Unknown city", _form: "Try again later" }
      }
    })
    expect(form.invalid([])).toEqual({ form: { _errors: { name: "", address: "", _form: "" } } })
  })

  it("rejects a declared _errors field, which every state already holds", () => {
    // @ts-expect-error _errors is reserved for validation messages.
    expect(() => state("form", { name: "", _errors: { name: "" } })).toThrow("form.errors")
  })
})
