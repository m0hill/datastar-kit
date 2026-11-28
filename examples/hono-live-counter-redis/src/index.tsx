import { serve } from "@hono/node-server"
import { Hono } from "hono"
import { event, reply, get, post } from "datastar-kit"
import { count, invalidations } from "./realtime/hub.js"

const DATASTAR_RUNTIME =
  "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"

const app = new Hono()

const Count = ({ value }: { readonly value: number }) => (
  <output
    id="count"
    aria-live="polite"
  >
    {value}
  </output>
)

const Counter = ({ value }: { readonly value: number }) => (
  <main
    id="counter"
    data-init={get("/live")}
  >
    <h1>Hono Redis live counter</h1>
    <p>Open this page in two tabs. Clicking increment in either tab updates both through Redis.</p>
    <button
      type="button"
      data-on:click={post("/increment")}
    >
      Increment
    </button>{" "}
    <Count value={value} />
  </main>
)

app.get("/", async () =>
  reply.page(<Counter value={await count.read()} />, {
    title: "Hono Redis live counter",
    head: [
      <script
        type="module"
        src={DATASTAR_RUNTIME}
      />
    ]
  })
)

app.get("/live", () =>
  reply.live(
    (signal) => invalidations.subscribe(signal),
    async () => [event.patch(<Count value={await count.read()} />)],
    { heartbeat: { intervalMs: 15_000, comment: "redis-live-counter" } }
  )
)

app.post("/increment", async () => {
  await count.increment()
  await invalidations.publish()
  // The live stream renders the new count in every open tab, this one included.
  return reply.done()
})

app.notFound((c) => c.text("Not Found", 404))

serve({ fetch: app.fetch, port: 3000 }, () => {
  console.log("Hono Redis live counter listening on http://localhost:3000")
})
