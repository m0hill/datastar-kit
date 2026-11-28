import { describe, expect, it } from "vitest"
import {
  dataAttrs,
  Fragment,
  h,
  mod,
  post,
  renderToString,
  state,
  type HtmlChild,
  type HtmlNode
} from "../src/index.js"
import { js, signal } from "./expr.js"

const form = state("form", { email: "", agree: false })
const count = signal<number, "count">("count")

const FieldJsx = (props: { readonly label: string; readonly children?: HtmlChild }) => (
  <label class="field">
    {props.label}
    {props.children}
  </label>
)
const FieldH = (props: { readonly label: string; readonly children?: HtmlChild }) =>
  h.label({ class: "field" }, props.label, props.children)

describe("h()", () => {
  it("renders exactly what the equivalent JSX renders", () => {
    const viaJsx = (
      <form
        data-signals={form}
        data-on:submit={mod(post("/signup"), { prevent: true })}
      >
        <FieldJsx label="Email">
          <input
            type="email"
            data-bind={form.refs.email}
          />
        </FieldJsx>
        <input
          type="checkbox"
          data-bind={form.refs.agree}
        />
        <>
          <output data-text={js`${count} * 2`} />
          <div data-ignore={mod({ self: true })} />
        </>
        <my-widget mode="compact" />
      </form>
    )

    const viaTagFunctions = h.form(
      {
        "data-signals": form,
        "data-on:submit": mod(post("/signup"), { prevent: true })
      },
      h(FieldH, { label: "Email" }, h.input({ type: "email", "data-bind": form.refs.email })),
      h.input({ type: "checkbox", "data-bind": form.refs.agree }),
      h(
        Fragment,
        null,
        h.output({ "data-text": js`${count} * 2` }),
        h.div({ "data-ignore": mod({ self: true }) })
      ),
      h("my-widget", { mode: "compact" })
    )

    expect(renderToString(viaTagFunctions)).toBe(renderToString(viaJsx))
    expect(renderToString(viaJsx)).toContain('data-on:submit__prevent="@post(&quot;/signup&quot;)"')
  })
  it("lets positional children replace props.children and passes them to components", () => {
    const Card = (props: { readonly title: string; readonly children: HtmlChild }) =>
      h.section({}, h.h2({}, props.title), props.children)

    expect(renderToString(h(Card, { title: "Hi" }, "a", "b"))).toBe(
      "<section><h2>Hi</h2>ab</section>"
    )
    expect(renderToString(h.p({ children: "from props" }))).toBe("<p>from props</p>")
    expect(renderToString(h.p({ children: "from props" }, "positional"))).toBe("<p>positional</p>")
  })
})

if (false) {
  const Greeting = (props: { readonly name: string }) => h.p({}, props.name)
  const NoProps = () => h.hr()

  // @ts-expect-error Misspelled Datastar attributes are excess properties, unlike in JSX.
  h.div({ "data-shwo": count })
  // @ts-expect-error The tag-name form checks props the same way.
  h("div", { "data-shwo": count })
  // @ts-expect-error Unknown non-hyphenated tags are rejected, as in JSX.
  h("dvi")
  // @ts-expect-error Text inputs bind strings or numbers, not booleans.
  h.input({ type: "text", "data-bind": form.refs.agree })
  // @ts-expect-error Void elements take no children, positional ones included.
  h.input({}, "x")
  // @ts-expect-error Void elements take no children, positional ones included.
  h("input", {}, "x")
  // @ts-expect-error Components require their props.
  h(Greeting)
  // @ts-expect-error Component props are type-checked.
  h(Greeting, { name: 1 })
  h(NoProps)
  h(Greeting, { name: "Ada" })
  const node: HtmlNode = h("my-widget", { mode: "compact" })
  // @ts-expect-error A component's result is any HtmlChild, not necessarily a node.
  const rendered: HtmlNode = h(Greeting, { name: "Ada" })
  void node
  void rendered
}
