import { Hono } from "hono"
import { client, reply, state, unsafeExpression, type SignalValue } from "datastar-kit"
import { ExampleLayout, pageHead } from "../layout.js"

const patchState = state<
  { counter: number; message: string; allChanges: SignalValue[]; counterChanges: SignalValue[] },
  "patch"
>("patch", {
  counter: 0,
  message: "Hello World",
  allChanges: [],
  counterChanges: []
})

// Datastar hands data-on-signal-patch the patch as `patch`, which a client(...) function cannot
// reach yet. This appends the patch to a list signal.
const recordPatchIn = (list: { readonly name: string }) =>
  unsafeExpression(`$${list.name}.push(patch)`)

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
        data-signals={patchState}
      >
        <div class="actions">
          <button
            data-on:click={client([patchState], ({ $ }) => {
              $.patch.message = `Updated: ${performance.now().toFixed(2)}`
            })}
          >
            Update Message
          </button>
          <button
            data-on:click={client([patchState], ({ $ }) => {
              $.patch.counter += 1
            })}
          >
            Increment Counter
          </button>
          <button
            class="error"
            data-on:click={client([patchState], ({ $ }) => {
              $.patch.allChanges = []
              $.patch.counterChanges = []
            })}
          >
            Clear All Changes
          </button>
        </div>
        <div class="grid">
          <section class="subdemo">
            <h2>Current Values</h2>
            <p>
              Counter: <span data-text={patchState.refs.counter}></span>
            </p>
            <p>
              Message: <span data-text={patchState.refs.message}></span>
            </p>
          </section>
          <section
            class="subdemo"
            data-on-signal-patch={recordPatchIn(patchState.refs.counterChanges)}
            data-on-signal-patch-filter={{ include: patchState.refs.counter }}
          >
            <h2>Counter Changes Only</h2>
            <pre
              class="signal-log"
              data-text={client([patchState], ({ $ }) =>
                JSON.stringify({ counterChanges: $.patch.counterChanges })
              )}
            ></pre>
          </section>
          <section
            class="subdemo"
            data-on-signal-patch={recordPatchIn(patchState.refs.allChanges)}
            data-on-signal-patch-filter={{
              exclude: [patchState.refs.allChanges, patchState.refs.counterChanges]
            }}
          >
            <h2>All Signal Changes</h2>
            <pre
              class="signal-log"
              data-text={client([patchState], ({ $ }) =>
                JSON.stringify({ allChanges: $.patch.allChanges })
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
