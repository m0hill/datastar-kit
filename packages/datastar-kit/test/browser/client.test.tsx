import { describe, expect, it } from "vitest"
import { z } from "zod"
import { command } from "../../src/command.js"
import { client, ref, state } from "../../src/index.js"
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

  it("passes args and string literals as written, though Datastar rewrites $, @ and ;", async () => {
    const tricky = 'a;b $count @post("/x") </script> "q" \\'
    await mount(
      <main>
        <span
          id="args"
          data-text={client([], (_, { value }) => value, { value: tricky })}
        />
        <span
          id="literal"
          data-text={client([], () => 'a;b $count @post("/x") </script> "q" \\')}
        />
      </main>
    )

    expect(text("#args")).toBe(tricky)
    expect(text("#literal")).toBe(tricky)
  })

  it("sends a request with the headers it is given", async () => {
    await mount(
      <button
        id="headers"
        type="button"
        data-on:click={client([], ({ post }) => {
          void post("/fixtures/inspect", { headers: { "x-test": "sent" } })
        })}
      />
    )

    query("#headers").click()
    await expect.poll(() => signalValue("inspected.header")).toBe("sent")
  })

  it("runs a function a bundler wrapped in __name to keep its name", async () => {
    // esbuild's keepNames writes this call; the browser has no __name of its own.
    // SAFETY: the source is an arrow function expression.
    const named = Function(
      'return ({ el }) => { const label = __name(function label() { return "ran" }, "label"); el.textContent = label() }'
    )() as (context: { readonly el: HTMLElement }) => void
    await mount(
      <span
        id="named"
        data-init={client([], named)}
      />
    )

    await expect.poll(() => text("#named")).toBe("ran")
  })
})

const note = state("note", { body: "Ship it" })
const SaveNote = command("put", "/fixtures/inspect/notes/:id", {
  state: note,
  input: z.object({ body: z.string() })
})

const Create = command("post", "/fixtures/inspect/created")
const Update = command("patch", "/fixtures/inspect/updated")
const Remove = command("delete", "/fixtures/inspect/removed")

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

  it("sends each command with its own method", async () => {
    await mount(
      <main>
        {[Create, Update, Remove].map((target) => (
          <button
            id={target.method}
            type="button"
            data-on:click={client([], ({ send }, { bound }) => void send(bound), {
              bound: target.at()
            })}
          />
        ))}
      </main>
    )

    for (const target of [Create, Update, Remove]) {
      query(`#${target.method}`).click()
      // oxlint-disable-next-line no-await-in-loop
      await expect.poll(() => signalValue("inspected.path")).toBe(target.path)
      expect(signalValue("inspected.method")).toBe(target.method.toUpperCase())
    }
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
