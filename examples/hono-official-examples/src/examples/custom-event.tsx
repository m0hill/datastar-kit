import { Hono } from "hono"
import { client, reply, state } from "datastar-kit"
import { ExampleLayout, pageHead } from "../layout.js"

const lastEvent = state("_lastEvent", { details: "Waiting for event..." })

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="Custom Event"
      slug="custom_event"
      summary="Listens to a browser CustomEvent and copies the event detail into a local signal."
      source="https://data-star.dev/examples/custom_event"
    >
      <div class="stack">
        <event-clock
          id="custom-event-target"
          class="event-output"
          data-signals={lastEvent}
          data-on:myevent={client([lastEvent], ({ $, evt }) => {
            $._lastEvent.details = evt.detail
          })}
          data-text={client([lastEvent], ({ $ }) => `Last Event Details: ${$._lastEvent.details}`)}
        ></event-clock>
      </div>
    </ExampleLayout>,
    {
      title: "Custom Event - Datastar Kit",
      head: pageHead(
        <script
          type="module"
          src="/public/build/event-clock.js"
        />
      )
    }
  )
)
