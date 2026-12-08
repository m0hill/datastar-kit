import { Hono } from "hono"
import { client, reply, state, type SignalValue } from "datastar-kit"
import { ExampleLayout, pageHead } from "../layout.js"

const values = state("_values", { counter: 0, message: "Hello World" })
const changes = state<{ all: SignalValue[]; counter: SignalValue[] }, "_changes">("_changes", {
  all: [],
  counter: []
})

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="On Signal Patch"
      slug="on_signal_patch"
      summary="Records signal patches with Datastar's signal-patch event hooks."
      source="https://data-star.dev/examples/on_signal_patch"
    >
      <div
        class="stack"
        data-signals={[values, changes]}
      >
        <div class="actions">
          <button
            data-on:click={client([values], ({ $ }) => {
              $._values.message = `Updated: ${performance.now().toFixed(2)}`
            })}
          >
            Update Message
          </button>
          <button
            data-on:click={client([values], ({ $ }) => {
              $._values.counter += 1
            })}
          >
            Increment Counter
          </button>
          <button
            class="error"
            data-on:click={client([changes], ({ $ }) => {
              $._changes.all = []
              $._changes.counter = []
            })}
          >
            Clear All Changes
          </button>
        </div>
        <div class="grid">
          <section class="subdemo">
            <h2>Current Values</h2>
            <p>
              Counter: <span data-text={values.refs.counter}></span>
            </p>
            <p>
              Message: <span data-text={values.refs.message}></span>
            </p>
          </section>
          <section
            class="subdemo"
            data-on-signal-patch={client([changes], ({ $, evt }) => {
              $._changes.counter.push(evt)
            })}
            data-on-signal-patch-filter={{ include: values.refs.counter }}
          >
            <h2>Counter Changes Only</h2>
            <pre
              class="signal-log"
              data-text={client([changes], ({ $ }) =>
                JSON.stringify({ counterChanges: $._changes.counter })
              )}
            ></pre>
          </section>
          <section
            class="subdemo"
            data-on-signal-patch={client([changes], ({ $, evt }) => {
              $._changes.all.push(evt)
            })}
            data-on-signal-patch-filter={{ exclude: changes }}
          >
            <h2>All Signal Changes</h2>
            <pre
              class="signal-log"
              data-text={client([changes], ({ $ }) =>
                JSON.stringify({ allChanges: $._changes.all })
              )}
            ></pre>
          </section>
        </div>
      </div>
    </ExampleLayout>,
    {
      title: "On Signal Patch - Datastar Kit",
      head: pageHead()
    }
  )
)
