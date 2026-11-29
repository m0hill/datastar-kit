import { Hono } from "hono"
import { client, reply, state } from "datastar-kit"
import { ExampleLayout, pageHead } from "../layout.js"

const order = state("_order", { info: "Initial order" })

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="Sortable"
      slug="sortable"
      summary="Combines SortableJS with a Datastar custom event to report the new order."
      source="https://data-star.dev/examples/sortable"
    >
      <div class="stack">
        <output
          class="event-output"
          data-signals={order}
          data-text={order.refs.info}
        ></output>
        <sortable-list
          id="sortContainer"
          class="sortable-list"
          data-on:reordered={client([order], ({ $, evt }) => {
            $._order.info = evt.detail.orderInfo
          })}
        >
          {Array.from({ length: 5 }, (_, index) => (
            <button type="button">Item {index + 1}</button>
          ))}
        </sortable-list>
      </div>
    </ExampleLayout>,
    {
      title: "Sortable - Datastar Kit",
      head: pageHead(
        <script
          type="module"
          src="/public/build/sortable-list.js"
        />
      )
    }
  )
)
