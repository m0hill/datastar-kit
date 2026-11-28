import { Hono } from "hono"
import { client, reply, state } from "datastar-kit"
import { ExampleLayout, pageHead } from "../layout.js"

const componentState = state("component", { _name: "Your Name", _reversed: "" })

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="Web Component"
      slug="web_component"
      summary="Keeps a custom element attribute synchronized from a Datastar signal."
      source="https://data-star.dev/examples/web_component"
    >
      <div
        class="stack"
        data-signals={componentState}
      >
        <label>
          Reversed
          <input
            type="text"
            data-bind={componentState.refs._name}
          />
        </label>
        <span data-text={componentState.refs._reversed}></span>
        <reverse-component
          // reverse-component is not a known element, so the event type is stated here.
          data-on:reverse={client<readonly [typeof componentState], CustomEvent>(
            [componentState],
            ({ $, evt }) => {
              // The page's script dispatches this event with a detail of { value: string }.
              $.component._reversed = String(evt.detail.value)
            }
          )}
          data-attr:name={componentState.refs._name}
        ></reverse-component>
      </div>
    </ExampleLayout>,
    {
      title: "Web Component - Datastar Kit",
      head: pageHead(
        <script
          type="module"
          src="/public/reverse-component.js"
        />
      )
    }
  )
)
