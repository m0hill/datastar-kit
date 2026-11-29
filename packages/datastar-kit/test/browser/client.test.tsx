import { describe, expect, it, vi } from "vitest"
import { client, ref, state } from "../../src/index.js"
import { datastarAtLeast, mount, query, signalValue, text, typeInto } from "./datastar.js"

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
          data-text={client((_, { value }) => value, { value: tricky })}
        />
        <span
          id="literal"
          data-text={client(() => 'a;b $count @post("/x") </script> "q" \\')}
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
        data-on:click={client(({ post }) => {
          void post("/fixtures/inspect", { headers: { "x-test": "sent" } })
        })}
      />
    )

    query("#headers").click()
    await expect.poll(() => signalValue("inspected.header")).toBe("sent")
  })

  it("sends DELETE through del, named as at the top level", async () => {
    await mount(
      <button
        id="del"
        type="button"
        data-on:click={client(({ del }) => {
          void del("/fixtures/echo")
        })}
      />,
      { count: 7, echo: { delete: 0 } }
    )

    query("#del").click()
    await expect.poll(() => signalValue("echo.delete")).toBe(7)
  })

  it.skipIf(!datastarAtLeast("1.0.4"))("sends QUERY through query", async () => {
    await mount(
      <button
        id="query"
        type="button"
        data-on:click={client(({ query }) => {
          void query("/fixtures/echo")
        })}
      />,
      { count: 7, echo: { query: 0 } }
    )

    query("#query").click()
    await expect.poll(() => signalValue("echo.query")).toBe(7)
  })

  it("sets and toggles a signal without a function", async () => {
    await mount(
      <main data-signals={[menu, form]}>
        <button
          id="toggle"
          type="button"
          data-on:click={menu.refs.open.toggle()}
        />
        <button
          id="set"
          type="button"
          data-on:click={form.refs.title.set("Renamed")}
        />
      </main>
    )

    query("#toggle").click()
    await expect.poll(() => signalValue("menu.open")).toBe(true)
    query("#toggle").click()
    await expect.poll(() => signalValue("menu.open")).toBe(false)
    query("#set").click()
    await expect.poll(() => signalValue("form.title")).toBe("Renamed")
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
        data-init={client(named)}
      />
    )

    await expect.poll(() => text("#named")).toBe("ran")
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

describe("client(...) beside page globals", () => {
  // A browser exposes each element with an id as a global of that name.
  it("receives the event when an element's id is patch", async () => {
    await mount(
      <main>
        <section id="patch">Patch notes</section>
        <button
          id="clicked"
          type="button"
          data-on:click={client(({ evt, el }) => {
            el.dataset.received = evt.type
          })}
        />
      </main>
    )

    query("#clicked").click()
    expect(query("#clicked").dataset.received).toBe("click")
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

// Last in the file: before 1.0.3, Datastar stops applying signal changes after a handler throws.
describe("client(...) that uses a server variable", () => {
  const explained = (error: unknown): string | undefined =>
    error instanceof ReferenceError ? error.message : undefined

  it("says to pass the value in args when the handler runs", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {})
    const serverLimit = 3
    await mount(
      <button
        id="capture"
        type="button"
        // oxlint-disable-next-line datastar-kit/no-server-capture -- the mistake under test.
        data-on:click={client(({ el }) => {
          el.dataset.limit = String(serverLimit)
        })}
      />
    )

    const failed = new Promise<ErrorEvent>((resolve) => {
      window.addEventListener(
        "error",
        (event) => {
          event.preventDefault()
          resolve(event)
        },
        { once: true }
      )
    })
    query("#capture").click()
    await failed

    const messages = logged.mock.calls.flat().map(explained)
    logged.mockRestore()
    expect(messages.join()).toMatch(/serverLimit.*pass the value in its args object/)
  })
})
