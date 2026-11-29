import { client, get, mod, post, preserve, ref, renderToString, state } from "datastar-kit"

const signup = state("signup", { email: "", accepted: false })
const search = state("search", { query: "" })
const ui = state("_ui", { saving: false, widgetReady: false, ticks: 0 })
const signupForm = ref("signupForm", "form")

const DebugPanel = () => (
  <aside
    data-json-signals={mod(
      {
        include: [signup.refs.email, signup.errors.email, search.refs.query, ui.refs.ticks]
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
    data-signals={[signup, search, ui]}
    data-on-signal-patch={mod(
      client(({ evt }) => console.log("patch", evt)),
      { debounce: "250ms" }
    )}
    data-on-signal-patch-filter={{
      include: [signup, search.refs.query]
    }}
  >
    <form
      id="signup-form"
      class="stack"
      data-indicator={ui.refs.saving}
      data-ref={signupForm}
      data-attr={{
        "aria-busy": ui.refs.saving
      }}
      data-attr:data-state={client([ui], ({ $ }) => ($._ui.saving ? "saving" : "idle"))}
      data-class={{ loading: ui.refs.saving, "has-errors": signup.errors.email }}
      data-style:opacity={client([ui], ({ $ }) => ($._ui.saving ? 0.6 : 1))}
      data-style:pointer-events={client([ui], ({ $ }) => ($._ui.saving ? "none" : "auto"))}
      data-on:submit={mod(post("/signup"), { prevent: true })}
    >
      <label for="email">Email</label>
      <input
        id="email"
        name="email"
        type="email"
        autocomplete="email"
        data-bind={signup.refs.email}
        data-attr:aria-invalid={client([signup], ({ $ }) => Boolean($.signup._errors.email))}
        data-on:input={mod(get("/validate/email", { contentType: "form" }), {
          debounce: { duration: "300ms", leading: true }
        })}
      />
      <small
        data-show={signup.errors.email}
        data-text={signup.errors.email}
      ></small>
      <small
        data-show={signup.errors._form}
        data-text={signup.errors._form}
      ></small>

      <label for="search">Search</label>
      <input
        id="search"
        name="search"
        type="search"
        data-bind={search.refs.query}
        data-on:input={mod(get("/search"), { throttle: "500ms" })}
      />

      <label>
        <input
          type="checkbox"
          data-bind={mod(signup.refs.accepted, { prop: "checked", event: ["input", "change"] })}
        />
        Accept terms
      </label>

      <button
        type="submit"
        data-attr:disabled={client(
          [signup, ui],
          ({ $ }) => $._ui.saving || !$._ui.widgetReady || !$.signup.email.includes("@")
        )}
        data-on:click={mod(
          client(() => console.log("submit clicked")),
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
        client([ui], ({ $ }) => {
          $._ui.ticks += 1
        }),
        {
          duration: "1s",
          leading: true,
          viewTransition: true
        }
      )}
    >
      <output data-text={client([search], ({ $ }) => `Search: ${$.search.query}`)}></output>
    </section>

    <my-widget
      data-on:widget-loaded={mod(ui.refs.widgetReady.set(true), { case: "camel" })}
      data-attr:user-email={signup.refs.email}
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
