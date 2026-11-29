import { Hono } from "hono"
import { client, event, reply, read, state } from "datastar-kit"
import { z } from "zod"
import { ExampleLayout, pageHead } from "../layout.js"

const pageSize = 10

const pagination = state("pagination", { offset: 0, limit: pageSize, _fetching: false })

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
        data-signals={pagination}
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
          data-indicator={pagination.refs._fetching}
          data-attr:aria-disabled={client([pagination], ({ $ }) => String($.pagination._fetching))}
          data-on:click={client([pagination], ({ $, get }) => {
            if (!$.pagination._fetching) void get("/examples/click_to_load/more")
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
  const result = await read.validate(
    c.req.raw,
    pagination,
    z.object({ offset: z.number(), limit: z.number() })
  )
  if (result.issues) return new Response("Invalid signals", { status: 400 })
  const { offset, limit } = result.value

  if (offset >= agents.length) return reply.patch(<EnoughClicking />)

  const nextOffset = offset + limit
  return reply.stream([
    event.signals(pagination.patch({ offset: nextOffset })),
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
