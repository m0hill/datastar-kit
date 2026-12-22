// Type-only checks for client(...): the attribute it is placed on types the function.
import {
  client,
  mod,
  ref,
  state,
  type DatastarFetchDetail,
  type DatastarSignalPatch
} from "../src/index.js"

const form = state("form", { title: "", count: 0 })
const menu = state("menu", { open: false })

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
declare const probe: <T>(value: T) => {
  exact<U>(this: void, ...ok: Equal<T, U> extends true ? [] : [never]): void
}

export const placed = (
  <main>
    <input
      data-on:keydown={client([form], ({ evt, el, $ }) => {
        probe(evt).exact<KeyboardEvent>()
        probe(el).exact<HTMLInputElement>()
        if (evt.key === "Enter") $.form.title = el.value
      })}
    />
    <dialog
      data-effect={client([menu], ({ $, el, evt }) => {
        probe(el).exact<HTMLDialogElement>()
        probe(evt).exact<undefined>()
        if ($.menu.open && !el.open) el.showModal()
      })}
      data-on:click={client([menu], ({ evt, el, $ }) => {
        probe(evt).exact<PointerEvent>()
        if (evt.target === el) $.menu.open = false
      })}
    />
    <form
      data-on:submit={mod(
        client([form], ({ evt, el }) => {
          probe(evt).exact<SubmitEvent>()
          probe(el).exact<HTMLFormElement>()
        }),
        { prevent: true }
      )}
    />
    <div
      data-on:picked={client([form], ({ evt, $ }) => {
        probe(evt).exact<CustomEvent<unknown>>()
        $.form.title = String(evt.detail)
      })}
    />
    <section
      data-on:datastar-fetch={client([menu], ({ evt, el, $ }) => {
        probe(evt).exact<CustomEvent<DatastarFetchDetail>>()
        if (evt.detail.el === el && evt.detail.type === "retrying") $.menu.open = false
      })}
    />
    <ul data-show={client([menu], ({ $ }) => $.menu.open)} />
    <button data-attr:aria-expanded={client([menu], ({ $ }) => String($.menu.open))} />
    <small
      data-text={client([form], ({ $ }, { max }) => `${max - $.form.title.length} left`, {
        max: 12
      })}
    />
    <svg>
      <circle data-on:click={client(({ el }) => probe(el).exact<SVGCircleElement>())} />
    </svg>
  </main>
)

// Written apart from its attribute: annotate it, and the attribute checks the placement.
const onKey = client([form], ({ evt }: { evt: KeyboardEvent }) => evt.key)
const onAnyEvent = client([form], ({ evt }: { evt: Event }) => evt.type)
const needsDialog = client([menu], ({ el }: { el: HTMLDialogElement }) => el.open)
// Unannotated, a stored function uses no event, so it fits any attribute.
const close = client([menu], ({ $, evt }) => {
  probe(evt).exact<unknown>()
  $.menu.open = false
})

export const misplaced = (
  <main>
    <input
      data-on:keydown={onKey}
      data-on:click={onAnyEvent}
    />
    <dialog data-effect={needsDialog} />
    <button
      data-on:click={close}
      data-on:keydown={close}
    />
    <dialog
      data-on:close={close}
      data-effect={close}
    />
    {/* @ts-expect-error a keydown handler on click */}
    <input data-on:click={onKey} />
    {/* @ts-expect-error a dialog function on a div */}
    <div data-effect={needsDialog} />
    {/* @ts-expect-error data-text needs a value, and this returns nothing */}
    <ul data-text={menu.refs.open.set(true)} />
    {/* @ts-expect-error a state the function did not list */}
    <ul data-show={client([menu], ({ $ }) => $.form.title)} />
  </main>
)

// @ts-expect-error a field the state does not have
client([form], ({ $ }) => $.form.missing)
client([form], ({ $ }) => {
  // @ts-expect-error a number field cannot hold a string
  $.form.count = "1"
})
// @ts-expect-error a function that reads args needs them passed
client([form], (_, { id }: { id: number }) => id)
// @ts-expect-error args must be JSON values, not functions
client([form], () => {}, { run: () => 1 })

const searchInput = ref("searchInput", "input")

export const refs = (
  <main>
    <input data-ref={searchInput} />
    {/* @ts-expect-error A ref to an input does not fit a div. */}
    <div data-ref={searchInput} />
    <button
      type="button"
      data-on:click={client([searchInput, form], ({ $ }) => {
        probe($.searchInput).exact<HTMLInputElement>()
        $.searchInput.focus()
        $.form.title = $.searchInput.value
      })}
    />
  </main>
)

export const lifecycle = (
  <section
    data-on-intersect={client([form], ({ el }) => probe(el).exact<HTMLElement>())}
    data-on-signal-patch={client([form], ({ $, evt }) => {
      probe(evt).exact<DatastarSignalPatch>()
      probe($.form._errors).exact<Record<"title" | "count" | "_form", string>>()
      $.form._errors.title = ""
    })}
  />
)

// A browser-only state has no messages, so `$` shows only its fields.
const panel = state("_panel", { open: false })
export const browserOnly = (
  <button
    data-on:click={client([panel], ({ $ }) => {
      probe($._panel).exact<{ open: boolean }>()
    })}
  />
)

declare module "../src/jsx-runtime.js" {
  interface CustomJsxEvents {
    reverse: { readonly value: string }
  }
}

export const customEvents = (
  <main>
    <div
      data-on:reverse={client([form], ({ evt, $ }) => {
        probe(evt).exact<CustomEvent<{ readonly value: string }>>()
        $.form.title = evt.detail.value
      })}
    />
    <reverse-text
      data-on:reverse={client([form], ({ evt, el }) => {
        probe(evt.detail.value).exact<string>()
        probe(el).exact<HTMLElement>()
      })}
    />
  </main>
)

// Through mod(...), lifecycle attributes still type the function from the element.
export const modified = (
  <form
    data-on-intersect={mod(
      client(({ el }) => probe(el).exact<HTMLFormElement>()),
      { once: true }
    )}
    data-on-signal-patch={mod(
      client(({ evt, el }) => {
        probe(evt).exact<DatastarSignalPatch>()
        probe(el).exact<HTMLFormElement>()
      }),
      { debounce: "1s" }
    )}
    data-init={mod(
      client(({ el }) => probe(el).exact<HTMLFormElement>()),
      { delay: "1s" }
    )}
    data-on-interval={mod(
      client(({ el }) => probe(el).exact<HTMLFormElement>()),
      { duration: "1s" }
    )}
    data-class:busy={mod(
      client(({ el }) => el.checkValidity()),
      { case: "kebab" }
    )}
  />
)

// set and toggle are actions: they fit an event, not a value attribute.
export const writes = (
  <main>
    <button data-on:click={menu.refs.open.toggle()} />
    <button data-on:click={form.refs.title.set("")} />
    {/* @ts-expect-error data-show needs a value, and an assignment has none */}
    <div data-show={menu.refs.open.toggle()} />
  </main>
)

export const values = (
  <main>
    <input data-style:color={client(({ el }) => el.value)} />
    <input data-style={client(({ el }) => ({ opacity: el.value.length ? 1 : 0.5 }))} />
    <input data-attr={client(({ el }) => ({ title: el.value }))} />
    <input data-class={client(({ el }) => ({ empty: !el.value }))} />
    <input data-style={{ opacity: client(({ el }) => el.value.length) }} />
    <input data-class={{ empty: client(({ el }) => !el.value) }} />
    <input data-attr={{ title: client(({ el }) => el.value) }} />
    {/* @ts-expect-error a CSS value cannot be an object */}
    <input data-style:color={client(() => ({ bad: true }))} />
    {/* @ts-expect-error CSS property names use kebab-case in JSX and require CSS values */}
    <div data-style:background-color={client(() => [1, 2])} />
    {/* @ts-expect-error an action returns no attribute value */}
    <button data-attr:disabled={menu.refs.open.toggle()} />
    {/* @ts-expect-error a class expression must return a map */}
    <input data-class={client(() => true)} />
    {/* @ts-expect-error attributes cannot serialize bigint */}
    <div data-attr:title={client(() => 12n)} />
    {/* @ts-expect-error an async function would display [object Promise] */}
    <output data-text={client(async () => "ok")} />
    {/* @ts-expect-error a promise is always truthy */}
    <div data-show={client(({ get }) => get("/items"))} />
    <button
      data-on:click={client(async ({ post }) => {
        await post("/save")
      })}
    />
  </main>
)
