import { describe, expect, it } from "vitest"
import { client, get, mod, reply, ref, state, UnplacedSignalError } from "../src/index.js"

const form = state("form", { title: "" })
const menu = state("_menu", { open: false })
const search = ref("searchInput", "input")

describe("a page that reads a state or ref", () => {
  it("renders when it puts every state and ref it reads on itself", () => {
    expect(() =>
      reply.page(
        <main data-signals={[form, menu]}>
          <input
            data-bind={form.refs.title}
            data-ref={search}
          />
          <p data-text={form.errors.title} />
          <p data-text={form.errors._form} />
          <ul
            data-show={client(
              [menu, search],
              ({ $ }) => $._menu.open && $.searchInput.value !== ""
            )}
          />
        </main>
      )
    ).not.toThrow()
  })

  it("throws, naming each state it never puts on itself", () => {
    const page = () =>
      reply.page(
        <main>
          <input data-bind={form.refs.title} />
          <ul data-show={client([menu], ({ $ }) => $._menu.open)} />
        </main>
      )
    expect(page).toThrow(UnplacedSignalError)
    expect(page).toThrow("The page reads $form, $_menu")
  })

  it("reports missing fields when different views reuse the same state name", () => {
    const editor = state("form", { address: { city: "" }, title: "" })
    const summary = state("form", { address: { region: "" }, title: "" })
    const page = () =>
      reply.page(
        <main data-signals={summary.from({ title: "Preview" })}>
          <input data-bind={editor.refs.address.city} />
        </main>
      )
    expect(page).toThrow(UnplacedSignalError)
    expect(page).toThrow("$form.address.city")
  })

  it("does not mistake an element ref for a state that has the same name", () => {
    const input = ref("form", "input")
    expect(() =>
      reply.page(
        <input
          data-ref={input}
          data-bind={form.refs.title}
        />
      )
    ).toThrow("$form.title")
  })

  it("throws for a ref no element sets", () => {
    expect(() =>
      reply.page(<button data-on:click={client([search], ({ $ }) => $.searchInput.focus())} />)
    ).toThrow("The page reads $searchInput")
  })

  it("counts the states a fetch action's filter sends and the signal a set writes", () => {
    expect(() =>
      reply.page(<button data-on:click={get("/search", { filterSignals: { include: form } })} />)
    ).toThrow("$form")
    expect(() => reply.page(<button data-on:click={form.refs.title.set("")} />)).toThrow("$form")
  })

  it("finds readers in maps, filters and modifiers, and in the head", () => {
    expect(() => reply.page(<p data-class={{ empty: form.refs.title }} />)).toThrow("$form")
    expect(() =>
      reply.page(
        <input
          data-on:input={mod(
            client([form], ({ $ }) => void $.form.title),
            { debounce: "200ms" }
          )}
        />
      )
    ).toThrow("$form")
    expect(() =>
      reply.page([], { head: <meta data-init={client([form], ({ $ }) => void $.form.title)} /> })
    ).toThrow("$form")
  })

  it("throws when it puts a state or ref on itself twice", () => {
    expect(() =>
      reply.page(
        <main data-signals={form}>
          <section data-signals={form.from({ title: "Draft" })} />
        </main>
      )
    ).toThrow("The page puts $form on itself more than once")
    expect(() =>
      reply.page(
        <main>
          <input data-ref={search} />
          <input data-ref={search} />
        </main>
      )
    ).toThrow("$searchInput")
  })

  it("throws when it shows a state's field messages without errors._form", () => {
    const page = () =>
      reply.page(
        <form data-signals={form}>
          <input data-bind={form.refs.title} />
          <small data-text={form.errors.title} />
        </form>
      )
    expect(page).toThrow("never its errors._form")
    expect(page).toThrow("data-text={form.errors._form}")
  })

  it("asks for no message on a page that shows none, or only clears one", () => {
    expect(() =>
      reply.page(
        <form data-signals={form}>
          <input
            data-bind={form.refs.title}
            data-on:input={form.errors.title.set("")}
          />
        </form>
      )
    ).not.toThrow()
  })
})
