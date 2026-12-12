import { Hono } from "hono"
import { event, reply, get, post } from "datastar-kit"
import { invalidations } from "./realtime/hub.js"

const DATASTAR_RUNTIME =
  "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"

let count = 0

export const app = new Hono()

const transitions = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
    @view-transition { navigation: auto; }
  }`}</style>
)

const Count = () => (
  <output
    id="count"
    aria-live="polite"
  >
    {count}
  </output>
)

const Counter = () => (
  <main
    id="counter"
    data-init={get("/live")}
  >
    <h1>Hono live counter</h1>
    <p>Open this page in two tabs. Clicking increment in either tab updates both.</p>
    <button
      type="button"
      data-on:click={post("/increment")}
    >
      Increment
    </button>{" "}
    <Count />
    <p>
      <a href="/snapshot">View a snapshot</a>
    </p>
  </main>
)

app.get("/", () =>
  reply.page(<Counter />, {
    title: "Hono live counter",
    head: [
      transitions,
      <script
        type="module"
        src={DATASTAR_RUNTIME}
      />
    ]
  })
)

app.get("/snapshot", () =>
  reply.page(
    <main>
      <h1>Counter snapshot</h1>
      <p>
        Count when this page loaded: <output>{count}</output>
      </p>
      <p>Increment in another tab, then press Back to see the current count.</p>
      <a href="/">Live counter</a>
    </main>,
    { title: "Counter snapshot", head: transitions }
  )
)

app.get("/live", () =>
  reply.live(
    (signal) => invalidations.subscribe(signal),
    () => [event.patch(<Count />)],
    { heartbeat: { intervalMs: 15_000, comment: "live-counter" } }
  )
)

app.post("/increment", () => {
  count += 1
  invalidations.publish()
  // The live stream renders the new count in every open tab, this one included.
  return reply.done()
})

app.notFound((c) => c.text("Not Found", 404))
