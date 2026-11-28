import { Hono } from "hono"
import { client, event, reply, read, state } from "datastar-kit"
import { z } from "zod"
import { ExampleLayout, pageHead } from "../layout.js"

const pageSize = 10

const schema = z.object({
  offset: z.number().default(0),
  limit: z.number().default(pageSize)
})

// `_fetching` stays in the browser: fields starting with _ are never sent.
const loadState = state("load", { offset: 0, limit: pageSize, _fetching: false })

const agents = Array.from({ length: 50 }, (_, index) => ({
  name: `Agent Smith ${index}`,
  email: `void${index + 1}@null.org`,
  id: (0x1982e3a7bb241055n + BigInt(index) * 0x12345n).toString(16)
}))

const AgentRows = ({ offset, limit }: { offset: number; limit: number }) => (
  <>
    {agents.slice(offset, offset + limit).map((agent) => (
      <tr>
        <td>{agent.name}</td>
        <td>{agent.email}</td>
        <td>{agent.id}</td>
      </tr>
    ))}
  </>
)

const EnoughClicking = () => (
  <div
    id="demo"
    class="stack"
  >
    <p>That’s enough clicking for you.</p>
    <iframe
      class="wide"
      width="560"
      height="315"
      src="https://www.youtube.com/embed/dQw4w9WgXcQ?si=Flaiw-OADzippqDg?rel=0&autoplay=1"
      title="YouTube video player"
      allow="autoplay"
      referrerpolicy="strict-origin-when-cross-origin"
    ></iframe>
  </div>
)

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="Click To Load"
      slug="click_to_load"
      summary="Requests the next slice of table rows and patches the body in place."
      source="https://data-star.dev/examples/click_to_load"
    >
      <div
        id="demo"
        data-signals={loadState}
      >
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>ID</th>
            </tr>
          </thead>
          <tbody id="agents">
            <AgentRows
              offset={0}
              limit={pageSize}
            />
          </tbody>
        </table>
        <button
          class="info wide"
          data-indicator={loadState.refs._fetching}
          data-attr:aria-disabled={client([loadState], ({ $ }) => String($.load._fetching))}
          data-on:click={client([loadState], ({ $, get }) => {
            if (!$.load._fetching) void get("/examples/click_to_load/more")
          })}
        >
          Load More
        </button>
      </div>
    </ExampleLayout>,
    {
      title: "Click To Load - Datastar Kit",
      head: pageHead()
    }
  )
)

example.get("/more", async (c) => {
  const parsed = await read.validate(c.req.raw, loadState, schema)
  if (parsed.issues) return new Response("Invalid signals", { status: 400 })
  const { offset, limit } = parsed.value
  const nextOffset = offset + limit

  if (offset >= agents.length) {
    return reply.patch(<EnoughClicking />)
  }

  return reply.stream([
    event.signals(loadState.patch({ offset: nextOffset, limit })),
    event.patch(
      <AgentRows
        offset={nextOffset}
        limit={limit}
      />,
      {
        selector: "#agents",
        mode: "append"
      }
    )
  ])
})
