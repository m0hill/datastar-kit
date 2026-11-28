import { client, get, mod, post, preserve, ref, renderToString, state } from "datastar-kit"

const form = state("form", {
  email: "",
  search: "",
  accepted: false,
  message: "",
  counter: 0,
  errors: {
    email: "",
    search: ""
  },
  items: [
    { id: "alpha", label: "Alpha" },
    { id: "beta", label: "Beta" }
  ],
  selections: [false, false]
})

const ui = state("_ui", { saving: false, widgetReady: false })
const panel = ref("panel", "form")

const DebugPanel = () => (
  <aside
    data-json-signals={mod(
      {
        include: [
          form.refs.email,
          form.refs.search,
          form.refs.counter,
          form.refs.errors.email,
          form.refs.errors.search
        ]
      },
      {
        terse: true
      }
    )}
  ></aside>
)

export const DatastarSyntaxCheck = () => (
  <main
    id="syntax-check"
    data-signals={[form, ui]}
    data-signals:items={[
      { id: "ordinary-array", label: "This array is a signal value, not modifiers" },
      { id: "second-object", label: "The second array item can be an object safely" }
    ]}
    data-on-signal-patch={mod(
      client([], ({ evt }) => console.log("patch", evt)),
      { debounce: "250ms" }
    )}
    data-on-signal-patch-filter={{
      include: [form.refs.email, form.refs.search, form.refs.counter]
    }}
  >
    <form
      id="signup-form"
      class="stack"
      data-indicator={ui.refs.saving}
      data-ref={panel}
      data-attr={{
        "aria-busy": ui.refs.saving
      }}
      data-attr:data-state={client([ui], ({ $ }) => ($._ui.saving ? "saving" : "idle"))}
      data-class={{ loading: ui.refs.saving, "has-errors": form.refs.errors.email }}
      data-style:opacity={client([ui], ({ $ }) => ($._ui.saving ? 0.6 : 1))}
      data-style:pointer-events={client([ui], ({ $ }) => ($._ui.saving ? "none" : "auto"))}
      data-on:submit={mod(post("/signup"), { prevent: true })}
    >
      <label htmlFor="email">Email</label>
      <input
        id="email"
        name="email"
        type="email"
        autocomplete="email"
        data-bind={form.refs.email}
        data-attr:aria-invalid={client([form], ({ $ }) => Boolean($.form.errors.email))}
        data-on:input={mod(get("/validate/email", { contentType: "form" }), {
          debounce: { duration: "300ms", leading: true }
        })}
      />
      <small
        data-show={form.refs.errors.email}
        data-text={form.refs.errors.email}
      ></small>

      <label htmlFor="search">Search</label>
      <input
        id="search"
        name="search"
        type="search"
        data-bind={form.refs.search}
        data-on:input={mod(get("/search"), { throttle: "500ms" })}
      />

      <label>
        <input
          type="checkbox"
          data-bind={mod(form.refs.accepted, { prop: "checked", event: ["input", "change"] })}
        />
        Accept terms
      </label>

      <button
        type="submit"
        data-attr:disabled={client(
          [form, ui],
          ({ $ }) => $._ui.saving || !$._ui.widgetReady || !$.form.email.includes("@")
        )}
        data-on:click={mod(
          client([], () => console.log("submit clicked")),
          {
            prevent: true,
            stop: true,
            once: true
          }
        )}
      >
        Create account
      </button>
    </form>

    <section
      id="live-search"
      data-on-intersect={mod(get("/search/visible"), { once: true, half: true })}
      data-on-interval={mod(
        client([form], ({ $ }) => {
          $.form.counter += 1
        }),
        {
          duration: "1s",
          leading: true,
          viewTransition: true
        }
      )}
    >
      <output data-text={client([form], ({ $ }) => `Search: ${$.form.search}`)}></output>
    </section>

    <my-widget
      data-on:widget-loaded={mod(
        client([ui], ({ $ }) => {
          $._ui.widgetReady = true
        }),
        { case: "camel" }
      )}
      data-attr:user-email={form.refs.email}
    ></my-widget>

    <div data-ignore={mod({ self: true })}>
      Third-party widget root; descendants can still be processed.
    </div>

    <details
      open
      data-preserve-attr={preserve("open", "class")}
    >
      <summary>Debug signals</summary>
      <DebugPanel />
    </details>
  </main>
)

export const renderedPreview = renderToString(<DatastarSyntaxCheck />)

console.log(renderedPreview)
