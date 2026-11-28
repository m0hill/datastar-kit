import { Hono } from "hono"
import { client, reply, state } from "datastar-kit"
import { ExampleLayout, pageHead } from "../layout.js"

const keypad = state("_keypad", { pressed: "" })

const keys = [
  "KEY ELSE",
  "CM",
  "OM",
  "FETCH",
  "SET",
  "EXEC",
  "TEST ALARM",
  "3",
  "2",
  "1",
  "ENTER",
  "CLEAR"
]

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="Event Bubbling"
      slug="event_bubbling"
      summary="Uses one delegated click listener to read button metadata from bubbled events."
      source="https://data-star.dev/examples/event_bubbling"
    >
      <div
        id="demo"
        data-signals={keypad}
      >
        <p>
          Key pressed: <span data-text={keypad.refs.pressed}></span>
        </p>
        <div
          id="event-bubbling-container"
          class="keypad"
          data-on:click={client([keypad], ({ $, evt }) => {
            if (!(evt.target instanceof Element)) return
            const id = evt.target.closest<HTMLElement>("button[data-id]")?.dataset.id
            if (id) $._keypad.pressed = id
          })}
        >
          {keys.map((key) => (
            <button
              data-id={key}
              class={key.includes(" ") ? "gray" : undefined}
            >
              {key.includes(" ") ? key.split(" ").map((part) => [part, <br />]) : key}
            </button>
          ))}
        </div>
      </div>
    </ExampleLayout>,
    {
      title: "Event Bubbling - Datastar Kit",
      head: pageHead()
    }
  )
)
