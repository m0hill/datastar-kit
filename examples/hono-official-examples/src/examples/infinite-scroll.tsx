import { Hono } from "hono"
import { client, event, reply, read, state, get } from "datastar-kit"
import { z } from "zod"
import { ExampleLayout, pageHead } from "../layout.js"

const agents = Array.from({ length: 100 }, (_, index) => ({
  name: `Agent Smith ${index}`,
  email: `void${index + 1}@null.org`,
  id: (0x65cd25028f98f158n + BigInt(index) * 0x6789n).toString(16)
}))

const pageSize = 10
const maxInitialRows = agents.length - pageSize

const schema = z.object({
  offset: z.number().int().min(0).max(agents.length).default(0),
  limit: z.number().int().min(1).max(50).default(pageSize)
})

const scrollState = state("scroll", { offset: 0, limit: pageSize })

const agentRows = (start: number, end: number) =>
  agents.slice(start, end).map((agent) => (
    <tr>
      <td>{agent.name}</td>
      <td>{agent.email}</td>
      <td>
        <code>{agent.id}</code>
      </td>
    </tr>
  ))

const Loader = () => (
  <div
    id="infinite-scroll-loader"
    class="loading-row"
    data-on-intersect={get("/examples/infinite_scroll/more")}
  >
    Loading...
  </div>
)

const EnoughScrolling = () => (
  <div
    id="demo"
    class="stack"
  >
    <p>That’s enough scrolling for you.</p>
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
      title="Infinite Scroll"
      slug="infinite_scroll"
      summary="Loads the next page automatically when the sentinel intersects the viewport."
      source="https://data-star.dev/examples/infinite_scroll"
    >
      <div
        id="demo"
        class="stack"
        data-signals={scrollState}
        data-init={client([scrollState], ({ $, get }) => {
          $.scroll.limit = Math.ceil(window.innerHeight / 44) + 4
          void get("/examples/infinite_scroll/initial")
        })}
      >
        <table>
          <caption>Agents</caption>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>ID</th>
            </tr>
          </thead>
          <tbody id="agents"></tbody>
        </table>
        <div
          id="infinite-scroll-loader"
          class="loading-row"
        >
          Loading...
        </div>
      </div>
    </ExampleLayout>,
    {
      title: "Infinite Scroll - Datastar Kit",
      head: pageHead()
    }
  )
)

example.get("/initial", async (c) => {
  const parsed = await read.validate(c.req.raw, scrollState, schema)
  if (parsed.issues) return new Response("Invalid signals", { status: 400 })
  const { limit } = parsed.value
  const initialRows = Math.min(Math.max(limit, pageSize), maxInitialRows)

  return reply.stream([
    event.signals(scrollState.patch({ offset: initialRows, limit: pageSize })),
    event.patch(agentRows(0, initialRows), { selector: "#agents", mode: "inner" }),
    event.patch(<Loader />)
  ])
})

example.get("/more", async (c) => {
  const parsed = await read.validate(c.req.raw, scrollState, schema)
  if (parsed.issues) return new Response("Invalid signals", { status: 400 })
  const { offset, limit } = parsed.value

  if (offset >= agents.length) {
    return reply.patch(<EnoughScrolling />)
  }

  const nextOffset = Math.min(offset + limit, agents.length)

  return reply.stream([
    event.signals(scrollState.patch({ offset: nextOffset, limit })),
    event.patch(agentRows(offset, nextOffset), { selector: "#agents", mode: "append" }),
    event.patch(<Loader />)
  ])
})
