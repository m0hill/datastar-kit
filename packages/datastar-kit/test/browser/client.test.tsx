import { describe, expect, it } from "vitest"
import { client, ref, state } from "../../src/index.js"
import { datastarAtLeast, mount, query, signalValue, text, typeInto } from "./datastar.js"

const menu = state("menu", { open: false })
const form = state("form", { title: "Fix login", picked: "" })
const draft = state("draft", { title: "Draft", open: false })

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
          id="marker"
          data-text={client((_, { value }) => value, { value: "\u{1F595}JS_kept_DS\u{1F680}" })}
        />
        <span
          id="literal"
          data-text={client(() => 'a;b $count @post("/x") </script> "q" \\')}
        />
      </main>
    )

    expect(text("#args")).toBe(tricky)
    expect(text("#literal")).toBe(tricky)
    // Datastar 1.0.0 to 1.0.2 cut out text between these markers.
    expect(text("#marker")).toBe("\u{1F595}JS_kept_DS\u{1F680}")
  })

  it("runs a handler that renames what it destructures", async () => {
    await mount(
      <main data-signals={[draft]}>
        <button
          id="renamed"
          type="button"
          data-on:click={client(
            ({ post: send }, { id }) => send(`/fixtures/inspect/issues/${id}/renamed`),
            {
              id: 9
            }
          )}
        />
        <button
          id="minified"
          type="button"
          // A minifier renames what a function destructures, as here.
          data-on:click={client(
            [draft],
            ({ el: t, $: n }, { id: e }) => {
              t.dataset.seen = n.draft.title + String(e)
            },
            { id: 3 }
          )}
        />
      </main>
    )

    query("#renamed").click()
    await expect
      .poll(() => signalValue("inspected.path"))
      .toBe("/fixtures/inspect/issues/9/renamed")
    query("#minified").click()
    expect(query("#minified").dataset.seen).toBe("Draft3")
  })

  it("returns the value of a one-expression function on a value attribute", async () => {
    await mount(
      <main data-signals={[draft]}>
        <span
          id="length"
          data-text={client([draft], ({ $ }) => $.draft.title.length)}
        />
        <span
          id="shown"
          data-show={client([draft], ({ $ }) => $.draft.open)}
        />
      </main>
    )

    expect(text("#length")).toBe("5")
    expect(query("#shown").style.display).toBe("none")
  })

  it("updates attributes, classes and styles derived from the same input", async () => {
    const search = state("lookup", { term: "" })
    await mount(
      <main data-signals={search}>
        <input
          id="term"
          data-bind={search.refs.term}
        />
        <button
          id="submit"
          data-attr={client([search], ({ $ }) => ({ disabled: !$.lookup.term }))}
          data-class={{ ready: client([search], ({ $ }) => $.lookup.term.length > 0) }}
          data-style:opacity={client([search], ({ $ }) => ($.lookup.term ? 1 : 0.5))}
        />
        <output
          id="result"
          data-style={client([search], ({ $ }) => ({ display: $.lookup.term ? "block" : "none" }))}
          data-attr={{ title: client([search], ({ $ }) => $.lookup.term) }}
          data-class={client([search], ({ $ }) => ({ empty: !$.lookup.term }))}
        />
      </main>
    )
    const button = query("#submit")
    const result = query("#result")
    expect(button.hasAttribute("disabled")).toBe(true)
    expect(button.style.opacity).toBe("0.5")
    expect(result.classList.contains("empty")).toBe(true)
    expect(result.style.display).toBe("none")

    typeInto("#term", "Tokyo")
    await expect.poll(() => result.title).toBe("Tokyo")
    expect(result.style.display).toBe("block")
    expect(result.classList.contains("empty")).toBe(false)
    expect(button.hasAttribute("disabled")).toBe(false)
    expect(button.style.opacity).toBe("1")
    expect(button.classList.contains("ready")).toBe(true)
  })

  it("keeps the meaning of source Datastar's scanner misreads", async () => {
    // Source as tsc or Node's type stripping leave it, comments included, built from text so the
    // test's own bundler cannot change it.
    const value = (source: string, args = {}) => {
      const fn: () => string = Function(`return ${source}`)()
      return client(fn, args)
    }
    const effect = (source: string, args = {}) => {
      const fn: () => void = Function(`return ${source}`)()
      return client(fn, args)
    }
    await mount(
      <main>
        <span
          id="comment"
          data-text={value("({ el }) => {\n  // open; or pinned\n  return el.id\n}")}
        />
        <span
          id="arrow-comment"
          data-text={value("({ el }, { k }) => // why\n  el.id + k", { k: "!" })}
        />
        <span
          id="block-comment"
          data-text={value("({ el }) => /* why */ { return el.id }")}
        />
        <span
          id="shadow"
          data-text={value("({ el: e }) => { const el = 3; return e.id + el }")}
        />
        <span
          id="backslash"
          data-text={value('() => { const sep = "\\\\"; return [sep, ";"].join("") }')}
        />
        <span
          id="loop"
          data-text={value('() => { for (;;) return "looped" }')}
        />
        <button
          id="quote"
          type="button"
          data-on:click={effect(
            'async ({ post, el }, { id }) => { el.dataset.quote = el.id.replace(/"/g, ""); await post("/fixtures/inspect/issues/" + id + "/quoted") }',
            { id: 5 }
          )}
        />
      </main>
    )

    expect(text("#comment")).toBe("comment")
    expect(text("#arrow-comment")).toBe("arrow-comment!")
    expect(text("#block-comment")).toBe("block-comment")
    expect(text("#shadow")).toBe("shadow3")
    expect(text("#backslash")).toBe("\\;")
    expect(text("#loop")).toBe("looped")
    query("#quote").click()
    await expect.poll(() => signalValue("inspected.path")).toBe("/fixtures/inspect/issues/5/quoted")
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

  it("keeps evt the patch beside the patch fetch action", async () => {
    await mount(
      <main data-signals={[patchLog]}>
        <section
          data-on-signal-patch={client([patchLog], async ({ $, evt, patch }) => {
            $.patchLog.seen = JSON.stringify(evt)
            await patch("/fixtures/inspect")
          })}
          data-on-signal-patch-filter={{ include: patchLog.refs.count }}
        />
        <button
          id="bump"
          type="button"
          data-on:click={patchLog.refs.count.set(5)}
        />
      </main>
    )

    query("#bump").click()
    await expect.poll(() => signalValue("patchLog.seen")).toBe('{"patchLog":{"count":5}}')
    await expect.poll(() => signalValue("inspected.method")).toBe("PATCH")
  })
})
