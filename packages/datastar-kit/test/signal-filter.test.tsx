import { describe, expect, it } from "vitest"
import { post, renderToString, setAll, signal, state, toggleAll } from "../src/index.js"

const form = state("form", { email: "", errors: { email: "" } })
const dialog = state("dialog", { open: false })

describe("signal filters built from refs and states", () => {
  it("selects a ref's own path and the paths below it", () => {
    const action = post("/save", { filterSignals: { include: form.refs.email } })

    expect(action.toDatastarExpression()).toBe(
      String.raw`@post("/save", {filterSignals: {"include": new RegExp("^(?:form\\.email)(?:\\.|$)", "")}})`
    )
  })

  it("selects every listed ref and state, in include and exclude", () => {
    const action = toggleAll({ include: [dialog, signal("standalone")], exclude: [form] })

    expect(action.toDatastarExpression()).toBe(
      String.raw`@toggleAll({"include": new RegExp("^(?:dialog|standalone)(?:\\.|$)", ""), "exclude": new RegExp("^(?:form)(?:\\.|$)", "")})`
    )
  })

  it("matches the state's paths and no path that only starts with its name", () => {
    const source = /new RegExp\((".*"), ""\)/.exec(
      setAll(false, { include: [form.refs.errors.email, dialog] }).toDatastarExpression()
    )?.[1]
    const pattern = new RegExp(JSON.parse(source ?? '""'))

    expect(["form.errors.email", "dialog", "dialog.open"].every((path) => pattern.test(path))).toBe(
      true
    )
    expect(["form.email", "dialogs.open", "other.dialog"].some((path) => pattern.test(path))).toBe(
      false
    )
  })

  it("resolves refs in filter attributes and leaves regular expressions alone", () => {
    expect(
      renderToString(
        <div
          data-on-signal-patch-filter={{ include: form.refs.email, exclude: /^form\.errors/ }}
          data-persist={{ include: dialog }}
        />
      )
    ).toBe(
      String.raw`<div data-on-signal-patch-filter="{&quot;include&quot;: new RegExp(&quot;^(?:form\\.email)(?:\\.|$)&quot;, &quot;&quot;), &quot;exclude&quot;: new RegExp(&quot;^form\\.errors&quot;, &quot;&quot;)}" data-persist="{&quot;include&quot;: new RegExp(&quot;^(?:dialog)(?:\\.|$)&quot;, &quot;&quot;)}"></div>`
    )
  })
})
