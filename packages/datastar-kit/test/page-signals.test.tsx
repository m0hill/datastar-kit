import { describe, expect, it } from "vitest"
import { z } from "zod"
import {
  action,
  client,
  command,
  get,
  mod,
  ref,
  state,
  UnplacedSignalError,
  unsafeExpression
} from "../src/index.js"
import { renderPage } from "../src/html.js"

const form = state("form", { title: "" })
const menu = state("_menu", { open: false })
const search = ref("searchInput", "input")

describe("a page that reads a state or ref", () => {
  it("renders when it puts every state and ref it reads on itself", () => {
    expect(() =>
      renderPage(
        <main data-signals={[form, menu]}>
          <input
            data-bind={form.refs.title}
            data-ref={search}
          />
          <p data-text={form.errors.title} />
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
      renderPage(
        <main>
          <input data-bind={form.refs.title} />
          <ul data-show={client([menu], ({ $ }) => $._menu.open)} />
        </main>
      )
    expect(page).toThrow(UnplacedSignalError)
    expect(page).toThrow("The page reads $form, $_menu")
  })

  it("throws for a ref no element sets", () => {
    expect(() =>
      renderPage(<button data-on:click={client([search], ({ $ }) => $.searchInput.focus())} />)
    ).toThrow("data-ref={searchInput}")
  })

  it("counts a command's state, which the command sends", () => {
    const rename = command("post", "/rename", {
      state: form,
      input: z.object({ title: z.string() })
    })
    expect(() => renderPage(<button data-on:click={rename.at()} />)).toThrow("$form")
  })

  it("counts the states a fetch action's filter sends and the refs an action is given", () => {
    expect(() =>
      renderPage(<button data-on:click={get("/search", { filterSignals: { include: form } })} />)
    ).toThrow("$form")
    expect(() => renderPage(<button data-on:click={action("track", form.refs.title)} />)).toThrow(
      "$form"
    )
  })

  it("finds readers in maps, filters and modifiers, and in the head", () => {
    expect(() => renderPage(<p data-class={{ empty: form.refs.title }} />)).toThrow("$form")
    expect(() =>
      renderPage(
        <input
          data-on:input={mod(
            client([form], ({ $ }) => void $.form.title),
            { debounce: "200ms" }
          )}
        />
      )
    ).toThrow("$form")
    expect(() => renderPage(<pre data-json-signals={{ include: [form.refs.title] }} />)).toThrow(
      "$form"
    )
    expect(() =>
      renderPage([], { head: <meta data-init={client([form], ({ $ }) => void $.form.title)} /> })
    ).toThrow("$form")
  })

  it("trusts a page whose data-signals is an unsafeExpression, which nobody can list", () => {
    expect(() =>
      renderPage(
        <main data-signals={unsafeExpression("{form: {title: ''}}")}>
          <input data-bind={form.refs.title} />
        </main>
      )
    ).not.toThrow()
  })
})
