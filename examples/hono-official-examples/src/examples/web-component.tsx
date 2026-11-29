import { Hono } from "hono"
import { client, reply, state } from "datastar-kit"
import { ExampleLayout, pageHead } from "../layout.js"

const reverser = state("_reverser", { name: "Your Name", reversed: "" })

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
        data-signals={reverser}
      >
        <label>
          Reversed
          <input
            type="text"
            data-bind={reverser.refs.name}
          />
        </label>
        <span data-text={reverser.refs.reversed}></span>
        <reverse-component
          data-on:reverse={client([reverser], ({ $, evt }) => {
            $._reverser.reversed = evt.detail.value
          })}
          data-attr:name={reverser.refs.name}
        ></reverse-component>
      </div>
    </ExampleLayout>,
    {
      title: "Web Component - Datastar Kit",
      head: pageHead(
        <script
          type="module"
          src="/public/build/reverse-component.js"
        />
      )
    }
  )
)
