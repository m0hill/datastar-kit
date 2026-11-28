import { describe, expect, it } from "vitest"
import { z } from "zod"
import { command } from "../../src/command.js"
import { client, mod, ref, state } from "../../src/index.js"
import { mount, query, signalValue, text, typeInto } from "./datastar.js"

const menu = state("menu", { open: false })
const form = state("form", { title: "Fix login", picked: "" })

// Real Datastar running browser code written as TypeScript functions.
describe("client(...)", () => {
  it("runs a handler with branches, element calls and a server value", async () => {
    await mount(
      <main data-signals={[menu, form]}>
        <input
          id="title"
          data-bind={form.refs.title}
          data-on:keydown={client(
            [form],
            ({ evt, el, $, post }, { id }) => {
              if (evt.key === "Escape") {
                el.blur()
                return
              }
              if (evt.key === "Enter" && $.form.title.trim() !== "") {
                void post(`/fixtures/inspect/issues/${id}/rename`)
              }
            },
            { id: 42 }
          )}
        />
      </main>
    )

    const input = query("#title")
    input.focus()
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
    expect(document.activeElement).not.toBe(input)

    typeInto("#title", "   ")
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    typeInto("#title", "Fix signup")
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    await expect
      .poll(() => signalValue("inspected.path"))
      .toBe("/fixtures/inspect/issues/42/rename")
  })

  it("toggles state and derives visibility and ARIA from it", async () => {
    await mount(
      <main data-signals={[menu, form]}>
        <button
          id="toggle"
          type="button"
          data-on:click={client([menu], ({ $ }) => {
            $.menu.open = !$.menu.open
          })}
          data-attr:aria-expanded={client([menu], ({ $ }) => String($.menu.open))}
        />
        <ul
          id="list"
          data-show={client([menu], ({ $ }) => $.menu.open)}
        />
      </main>
    )

    expect(query("#toggle").getAttribute("aria-expanded")).toBe("false")
    expect(query("#list").style.display).toBe("none")
    query("#toggle").click()
    await expect.poll(() => query("#toggle").getAttribute("aria-expanded")).toBe("true")
    expect(query("#list").style.display).toBe("")
  })

  it("keeps a multi-statement value function whole", async () => {
    await mount(
      <main data-signals={[menu, form]}>
        <small
          id="count"
          data-text={client(
            [form],
            ({ $ }, { max }) => {
              const used = $.form.title.length
              const left = max - used
              return left < 0 ? `${-left} over` : `${left} left`
            },
            { max: 12 }
          )}
        />
        <input
          id="title"
          data-bind={form.refs.title}
        />
      </main>
    )

    typeInto("#title", "Fix login")
    await expect.poll(() => text("#count")).toBe("3 left")
    typeInto("#title", "Fix login and signup")
    await expect.poll(() => text("#count")).toBe("8 over")
  })

  it("reads a custom event's detail, and runs inside mod(...)", async () => {
    await mount(
      <main data-signals={[menu, form]}>
        <div
          id="picker"
          data-on:picked={mod(
            client([form], ({ evt, $ }) => {
              $.form.picked = String(evt.detail)
            }),
            { once: true }
          )}
        />
        <span
          id="picked"
          data-text={client([form], ({ $ }) => $.form.picked)}
        />
      </main>
    )

    query("#picker").dispatchEvent(new CustomEvent("picked", { detail: "u7" }))
    await expect.poll(() => text("#picked")).toBe("u7")
    query("#picker").dispatchEvent(new CustomEvent("picked", { detail: "u8" }))
    expect(text("#picked")).toBe("u7")
  })

  it("opens and closes a dialog from an effect", async () => {
    // Its own state: signals outlive each test's markup.
    const modal = state("modal", { open: false })
    await mount(
      <main data-signals={modal}>
        <dialog
          id="dialog"
          data-effect={client([modal], ({ $, el }) => {
            if ($.modal.open && !el.open) el.showModal()
            if (!$.modal.open && el.open) el.close()
          })}
        />
        <button
          id="open"
          type="button"
          data-on:click={client([modal], ({ $ }) => {
            $.modal.open = true
          })}
        />
      </main>
    )

    const dialog = query("#dialog")
    if (!(dialog instanceof HTMLDialogElement)) throw new Error("#dialog is not a dialog")
    expect(dialog.open).toBe(false)
    query("#open").click()
    await expect.poll(() => dialog.open).toBe(true)
  })
})

const note = state("note", { body: "Ship it" })
const SaveNote = command("put", "/fixtures/inspect/notes/:id", {
  state: note,
  input: z.object({ body: z.string() })
})

// A bound command sends only its own state, from an attribute or from a client(...) function.
describe("command(...)", () => {
  it("runs from an attribute and through send", async () => {
    await mount(
      <main data-signals={[note, form]}>
        <button
          id="direct"
          type="button"
          data-on:click={SaveNote.at({ id: "a b" })}
        />
        <button
          id="sent"
          type="button"
          data-on:click={client(
            [note],
            ({ $, send }, { save }) => {
              $.note.body = "Sent"
              void send(save)
            },
            { save: SaveNote.at({ id: 9 }) }
          )}
        />
      </main>
    )

    query("#direct").click()
    await expect.poll(() => signalValue("inspected.path")).toBe("/fixtures/inspect/notes/a b")
    expect(signalValue("inspected.method")).toBe("PUT")
    expect(signalValue("inspected.body")).toBe('{"note":{"body":"Ship it"}}')

    query("#sent").click()
    await expect.poll(() => signalValue("inspected.path")).toBe("/fixtures/inspect/notes/9")
    expect(signalValue("inspected.method")).toBe("PUT")
    expect(signalValue("inspected.body")).toBe('{"note":{"body":"Sent"}}')
  })
})

const searchBox = ref("searchBox", "input")

describe("ref(...)", () => {
  it("hands a client(...) function the element data-ref set", async () => {
    await mount(
      <main data-signals={[form]}>
        <input
          id="search-box"
          data-ref={searchBox}
        />
        <button
          id="focus"
          type="button"
          data-on:click={client([searchBox], ({ $ }) => $.searchBox.focus())}
        />
      </main>
    )

    query("#focus").click()
    await expect.poll(() => document.activeElement?.id).toBe("search-box")
  })
})

const patchLog = state("patchLog", { seen: "", count: 0 })

describe("client(...) on data-on-signal-patch", () => {
  it("receives the patch Datastar applied as evt", async () => {
    await mount(
      <main data-signals={[patchLog]}>
        <section
          data-on-signal-patch={client([patchLog], ({ $, evt }) => {
            $.patchLog.seen = JSON.stringify(evt)
          })}
          data-on-signal-patch-filter={{ include: patchLog.refs.count }}
        />
        <button
          id="bump"
          type="button"
          data-on:click={client([patchLog], ({ $ }) => {
            $.patchLog.count += 1
          })}
        />
      </main>
    )

    query("#bump").click()
    await expect.poll(() => signalValue("patchLog.seen")).toBe('{"patchLog":{"count":1}}')
  })
})

const SaveStatus = command("put", "/fixtures/inspect/status/:id", {
  form: z.object({ status: z.string() })
})

describe("form command(...)", () => {
  it("sends the closest form's fields from an attribute and through send", async () => {
    await mount(
      <main data-signals={[note]}>
        <form data-on:change={SaveStatus.at({ id: 1 })}>
          <select
            id="status"
            name="status"
          >
            <option value="todo">Todo</option>
            <option value="done">Done</option>
          </select>
          <button
            id="send-form"
            type="button"
            data-on:click={client([], ({ send }, { save }) => send(save), {
              save: SaveStatus.at({ id: 2 })
            })}
          />
        </form>
      </main>
    )

    const select = query("#status")
    if (!(select instanceof HTMLSelectElement)) throw new Error("expected a select")
    select.value = "done"
    select.dispatchEvent(new Event("change", { bubbles: true }))
    await expect.poll(() => signalValue("inspected.path")).toBe("/fixtures/inspect/status/1")
    expect(signalValue("inspected.body")).toBe("status=done")

    query("#send-form").click()
    await expect.poll(() => signalValue("inspected.path")).toBe("/fixtures/inspect/status/2")
    expect(signalValue("inspected.method")).toBe("PUT")
    expect(signalValue("inspected.body")).toBe("status=done")
  })
})
