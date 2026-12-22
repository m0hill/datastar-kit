# HTML, JSX, and h()

Datastar Kit renders HTML on the server. Write views in TSX or with plain `h()` function calls: both are first-class, go through the same element core, and render identical HTML. Neither is a browser component runtime, virtual DOM, or hydration system.

| Write views with | When                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| TSX              | You like markup-shaped code, or your framework (Hono, Elysia) already uses JSX.                                     |
| `h()`            | You want plain `.ts` files with no JSX setup, props you can build and spread as objects, or stricter typo checking. |

You can mix them freely: a TSX component can render an `h()` tree, and the other way around.

## Setup

Configure TypeScript's automatic JSX runtime:

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "datastar-kit"
  }
}
```

Then write synchronous view functions:

```tsx
import { renderToString, post } from "datastar-kit"

const SaveButton = () => (
  <button
    type="button"
    data-on:click={post("/settings/save")}
  >
    Save
  </button>
)

const html = renderToString(<SaveButton />)
```

View functions receive data and return HTML. Load data in handlers or route loaders before rendering.

## Function views with h()

`h()` needs no compiler setup. Call `h.<tag>(props, ...children)` for HTML and SVG tags,
`h(Component, props, ...children)` for components, and `h("my-element", props, ...children)` for
custom elements or a tag chosen at runtime:

```ts
import { client, h, mod, post, renderToString, state, type HtmlChild } from "datastar-kit"

const form = state("form", { email: "", count: 0 })

const Field = (props: { readonly label: string; readonly children?: HtmlChild }) =>
  h.label({ class: "field" }, props.label, props.children)

const SignupForm = () =>
  h.form(
    {
      "data-signals": form,
      "data-on:submit": mod(post("/signup"), { prevent: true })
    },
    h(Field, { label: "Email" }, h.input({ type: "email", "data-bind": form.refs.email })),
    h.output({ "data-text": client([form], ({ $ }) => $.form.count * 2) }),
    h.button({ type: "submit" }, "Sign up")
  )

const html = renderToString(SignupForm())
```

Props are typed exactly like the matching JSX element, so every example in this guide works the
same way with `h()`. Because props are an object literal, TypeScript also rejects misspelled
attributes such as `"data-shwo"` or `"aria-labl"`, which JSX lets through. Add custom `data-*`
attributes with `...dataAttrs({ "data-testid": "row" })`.

Positional children replace `props.children`. `Fragment` groups children without a wrapper:
`h(Fragment, null, a, b)`, though an array of children works too.

Prefer `h.div(...)` over `h("div", ...)` for known tags. `h.div(...)` and JSX type props from the
tag, so a `client(...)` function gets the right `el` and `evt`.

## Datastar attributes

TSX and `h()` use native Datastar attribute names directly. Datastar Kit serializes signal refs,
expressions, action helpers, and object-valued signal maps for `data-*` attributes. The examples
below use TSX:

```tsx
import { mod, post, state } from "datastar-kit"

const login = state("login", { password: "" })

const LoginForm = () => (
  <form
    data-signals={login}
    data-on:submit={mod(post("/login"), { prevent: true })}
  >
    <input
      type="password"
      data-bind={login.refs.password}
    />
    <small
      data-show={login.errors.password}
      data-text={login.errors.password}
    />
    <small data-text={login.errors._form} />
  </form>
)
```

Ordinary HTML attributes take strings and render them as written. Datastar's expression attributes
do not take strings: Datastar would run a string as code nothing checks. Give them a state ref, a
`client(...)` function, a fetch action, or, for raw Datastar source, `unsafeExpression("...")`. When a
Datastar attribute needs modifiers, wrap the value with `mod(value, modifiers)`, such as
`data-on:input={mod(get("/search"), { debounce: "200ms" })}`.

Some Datastar attributes are plain string attributes rather than expression-valued attributes.
For example, `data-preserve-attr` expects a space-separated list of HTML attribute names. Use
`preserve(...)` to build that list without accidentally serializing an array expression:

```tsx
import { preserve } from "datastar-kit"

const filters = (
  <details
    open
    data-preserve-attr={preserve("open", "class")}
  >
    <summary>Filters</summary>
    ...
  </details>
)
```

## Typed attributes and autocomplete

Intrinsic elements have typed common attributes. Your editor autocompletes HTML tag names,
per-tag HTML attributes (`<input accept maxlength>`, `<form method enctype>`, ...), ARIA
attributes, and every Datastar attribute. Known attribute values are checked too: `data-bind` expects a compatible signal ref,
`data-show` expects an expression, `data-signals` expects a named state or a list of states, and
`<button type="...">` only accepts real button types. Native binding follows Datastar's adapters:
textareas write strings, file inputs write encoded file arrays, checkboxes write booleans or strings,
and multiple selects write string/number arrays. Custom elements remain loosely bound, and an
explicit `mod(ref, { prop: "..." })` opts into looser custom-property binding semantics.

Event names and their types come from TypeScript's `HTMLElementEventMap`. For example, a
`client(...)` handler on `data-on:formdata` can read `evt.formData`. Custom events such as
`data-on:widget-loaded` still type-check.

Datastar expression props are typed by what the browser will do with their result:

- `data-on:*`, `data-effect`, `data-init`, and lifecycle handlers require an effect: a fetch
  action or a `client(...)` function. A `client` function on `data-on:keydown` gets
  `evt: KeyboardEvent`.
- `data-text` accepts readable expressions, while `data-show` and `data-class:*` accept values that
  Datastar evaluates using JavaScript truthiness.
- `data-style` accepts CSS-compatible values, and whole style expressions must produce a style map.
- `data-signals` takes a state or a list of states. Signal filters take states, state refs, or a
  `RegExp`.

For one derived value, put `client(...)` on the keyed attribute. When several properties
share a calculation, return a map from one function. To mix refs and calculations, use
a map with a function only for the derived entry.

```tsx
const search = state("search", { term: "", _busy: false })

const Search = () => (
  <form data-signals={search}>
    <input data-bind={search.refs.term} />
    <button
      data-attr={{ disabled: search.refs._busy, title: client([search], ({ $ }) => $.search.term) }}
      data-style:opacity={client([search], ({ $ }) => ($.search._busy ? 0.5 : 1))}
      data-class={client([search], ({ $ }) => ({ empty: !$.search.term, busy: $.search._busy }))}
    >
      Search
    </button>
  </form>
)
```

Datastar uses the result immediately. A promise would be truthy even if it resolves to
`false`. Keep asynchronous work in event handlers and derive display values from signals.
TypeScript checks standard HTML and CSS keys directly in JSX. For arbitrary keys such as
custom properties or class names, prefer the map form for full value checking. TypeScript
can skip unknown hyphenated JSX attributes.

`unsafeExpression("...")` is the one escape hatch for hand-written Datastar source, and nothing
checks it. Primitive values such as `false` and `0` are not accepted at effect sites because they
cannot perform an effect.

Write HTML attribute names as HTML spells them (`maxlength`, `readonly`, `class`, `for`).
React-style names such as `className` and `htmlFor` are type errors. Radios and single selects can bind a signal typed as a union of their
values, such as a field declared with `state<{ theme: "light" | "dark" }>()("prefs", { theme: "light" })`.

Known elements reject misspelled normal attributes, and unknown element names must use the HTML
custom-element hyphen convention. An unregistered `<my-widget>` remains loosely typed, while a
module augmentation can give custom attributes and elements exact props:

```tsx
import { dataAttrs, ref, type Expr } from "datastar-kit"

declare module "datastar-kit/jsx-runtime" {
  interface CustomJsxAttributes {
    "data-focus-when"?: Expr<boolean>
    "hx-get"?: string
  }

  interface CustomJsxElements {
    "status-widget": { mode: "compact" | "full" }
  }

  // The detail each custom event carries, for data-on:<name> handlers.
  interface CustomJsxEvents {
    "status-change": { readonly status: string }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "status-widget": HTMLElement
  }
}

const statusWidget = ref("statusWidget", "status-widget")

<div
  {...dataAttrs({ "data-id": 42, "data-state": "ready" })}
  data-focus-when={ready}
  hx-get="/fragment"
/>
<status-widget
  id="status"
  class="panel"
  aria-label="Status"
  mode="compact"
  data-ref={statusWidget}
  data-show={ready}
>
  Ready
</status-widget>
<my-widget anything="loose" />
```

Register a custom event in `CustomJsxEvents`, and a `client(...)` function on `data-on:status-change` gets `evt.detail.status` typed. An unregistered custom event's `detail` is `unknown`. Datastar's own `datastar-fetch` event comes typed: its `detail` is a `DatastarFetchDetail`, with the fetch's `type` (`started`, `finished`, `error`, `retrying` or `retries-failed`) and the `el` that started it.

`ref(name, tag)` takes tags from the DOM's `HTMLElementTagNameMap`. To ref a custom element, declare
it there, as above, and register it in `CustomJsxElements` so its props are typed. TypeScript
intentionally gives unregistered custom elements loose props, so it cannot verify that a ref accepts
the element written by Datastar.

Direct primitive dataset attributes such as `<li data-id={todo.id}>` remain valid. Use
`dataAttrs(...)` when composing a dynamic primitive attribute bag; custom Datastar plugins that
accept expressions or objects should be registered exactly. Ordinary HTML and custom-element
attributes must remain primitive because server rendering writes attributes, not JavaScript DOM
properties; put expressions or structured values behind a `data-*` attribute. Modifier wrappers
remain limited to built-in Datastar attributes with known modifier metadata.

TypeScript itself deliberately accepts unknown JSX attribute names containing a hyphen, even when
an element has no matching property. It therefore cannot diagnose names such as `aria-labl` or
`data-shwo` on its own. Review hyphenated standard and Datastar names carefully, and use exact
module-augmentation registrations for custom rich attributes.

## Pages

`reply.page(...)` renders a full HTML document and returns a native `Response`:

```tsx
import { reply } from "datastar-kit"

const DATASTAR_RUNTIME =
  "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"

const ProjectsPage = (props: { projects: Project[] }) => (
  <main id="page">
    <h1>Projects</h1>
    <ProjectList projects={props.projects} />
  </main>
)

return reply.page(<ProjectsPage projects={projects} />, {
  title: "Projects",
  head: (
    <script
      type="module"
      src={DATASTAR_RUNTIME}
    />
  )
})
```

`title` renders a document `<title>`. `head` accepts one node or an array of nodes.

To run Datastar expressions, `client(...)` functions included, under a Content Security Policy without `unsafe-eval`, pass a per-request `nonce`. It renders as `data-nonce` on `<html>`, which turns on Datastar's [CSP mode](https://data-star.dev/reference/security#csp-mode) (Datastar 1.0.3+). Generate a new random nonce for every full-page response and send it in the `script-src` directive of your `Content-Security-Policy` header. The Datastar `<script>` tag needs the nonce too, unless your policy already allows its origin (for example `'self'` when you host Datastar yourself). Element patches need no nonce:

```tsx
const nonce = crypto.randomUUID()

return reply.page(
  <ProjectsPage projects={projects} />,
  {
    title: "Projects",
    nonce,
    head: (
      <script
        type="module"
        nonce={nonce}
        src={DATASTAR_RUNTIME}
      />
    )
  },
  {
    headers: {
      "Content-Security-Policy": `script-src 'nonce-${nonce}'`
    }
  }
)
```

A `client(...)` function is written into its attribute as Datastar code, `({ el }) => el.focus()` as `el.focus()`, so CSP mode compiles it like any other expression. Datastar's CSP mode is about meeting a policy, not about stopping injected markup: Datastar compiles any `data-*` attribute that reaches the page, nonce or not, so escaping your HTML is still what keeps it safe.

## Layouts

Layouts are plain functions. Put shared shell markup, navigation, scripts, and stable patch targets in the layout, then pass page-specific content through `children`.

```tsx
import type { HtmlChild } from "datastar-kit"

interface AppLayoutProps {
  title: string
  children?: HtmlChild
}

const AppLayout = (props: AppLayoutProps) => (
  <div id="app">
    <header>
      <a href="/">Acme</a>
      <nav>
        <a href="/projects">Projects</a>
        <a href="/settings">Settings</a>
      </nav>
    </header>

    <main id="page">
      <h1>{props.title}</h1>
      {props.children}
    </main>
  </div>
)

const ProjectsPage = (props: { projects: Project[] }) => (
  <AppLayout title="Projects">
    <ProjectList projects={props.projects} />
  </AppLayout>
)
```

For named regions such as sidebars, breadcrumbs, and toolbars, use normal props typed as `HtmlChild`:

```tsx
interface DashboardLayoutProps {
  title: string
  sidebar?: HtmlChild
  toolbar?: HtmlChild
  children?: HtmlChild
}

const DashboardLayout = (props: DashboardLayoutProps) => (
  <main id="dashboard">
    <aside id="sidebar">{props.sidebar}</aside>
    <section id="dashboard-main">
      <header>
        <h1>{props.title}</h1>
        <div class="toolbar">{props.toolbar}</div>
      </header>
      <div id="dashboard-content">{props.children}</div>
    </section>
  </main>
)
```

Those layout IDs can become patch boundaries:

```tsx
return reply.patch(<ProjectList projects={projects} />, {
  selector: "#dashboard-content",
  mode: "inner"
})
```

## Data loading

Keep I/O out of JSX. Handlers should load data, handle auth and errors, then render the view.

```tsx
async function loadDashboard(request: Request) {
  const user = await requireUser(request)

  const [projects, notifications] = await Promise.all([
    db.projects.forUser(user.id),
    db.notifications.forUser(user.id)
  ])

  return { user, projects, notifications }
}

export async function dashboardRoute(request: Request): Promise<Response> {
  const data = await loadDashboard(request)

  return reply.page(
    <DashboardLayout
      title="Dashboard"
      sidebar={<Sidebar user={data.user} />}
    >
      <ProjectList projects={data.projects} />
      <Notifications items={data.notifications} />
    </DashboardLayout>,
    { title: "Dashboard" }
  )
}
```

Avoid async JSX components:

```tsx
// Avoid: I/O hidden inside rendering.
const Dashboard = async () => <main>{await loadSomething()}</main>
```

If a region is slow or live, render a shell and patch that region separately:

```tsx
const DashboardShell = () => (
  <DashboardLayout title="Dashboard">
    <section
      id="stats"
      data-init={get("/dashboard/stats")}
    >
      Loading stats...
    </section>
  </DashboardLayout>
)

export async function statsRoute(): Promise<Response> {
  const stats = await loadStats()
  return reply.patch(<StatsPanel stats={stats} />)
}
```

## Escaping

Text and attribute values are escaped by default.

Use `unsafeHtml(...)` only for HTML that has already crossed your application's trust boundary, such as sanitized Markdown output or trusted renderer output.

```tsx
import { unsafeHtml } from "datastar-kit"

const body = unsafeHtml(sanitizedHtml)
```

## Rendering to a string

Use `renderToString(...)` when you need serialized HTML outside a response helper:

```tsx
import { renderToString, post } from "datastar-kit"

const html = renderToString(
  <button
    type="button"
    data-on:click={post("/save")}
  >
    Save
  </button>
)
```

Next: [Signals](signals.md).
