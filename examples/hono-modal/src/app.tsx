import { serveStatic } from "@hono/node-server/serve-static"
import { fileURLToPath } from "node:url"
import { Hono } from "hono"
import { reply, post, state } from "datastar-kit"

const DATASTAR_RUNTIME =
  "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"

const request = state("_request", { pending: false })
const dialogId = "confirm-modal"
export const app = new Hono()

app.use("/static/*", serveStatic({ root: fileURLToPath(new URL("../", import.meta.url)) }))

app.get("/", () =>
  reply.page(
    <main data-signals={request}>
      <h1>Datastar modal</h1>
      <p>Open the dialog and try Escape, Cancel or Confirm. Only Confirm contacts the server.</p>
      <div class="row">
        <button
          type="button"
          class="primary"
          commandfor={dialogId}
          command="show-modal"
        >
          Open dialog
        </button>
      </div>

      <dialog
        id={dialogId}
        aria-labelledby="confirm-modal-title"
        closedby="any"
        data-indicator={request.refs.pending}
        data-on:submit={post("/modal/confirm")}
      >
        <form
          method="dialog"
          class="modal"
        >
          <h2 id="confirm-modal-title">Confirm the action</h2>
          <p>The server will send back the time of your confirmation.</p>
          <div class="modal-actions">
            <button
              type="button"
              class="secondary"
              commandfor={dialogId}
              command="close"
              autofocus
            >
              Cancel
            </button>
            <button
              type="submit"
              class="danger"
              data-attr:disabled={request.refs.pending}
            >
              Confirm
            </button>
          </div>
        </form>
      </dialog>

      <div
        role="status"
        class="result"
      >
        <span
          data-show={request.refs.pending}
          style="display: none"
        >
          Waiting for the server…{" "}
        </span>
        <span id="last-action">No confirmation yet.</span>
      </div>
    </main>,
    {
      title: "Datastar Hono modal",
      head: [
        <link
          rel="stylesheet"
          href="/static/styles.css"
        />,
        <script
          type="module"
          src={DATASTAR_RUNTIME}
        />
      ]
    }
  )
)

app.post("/modal/confirm", () =>
  reply.patch(<span id="last-action">Last confirmed at {new Date().toLocaleTimeString()}.</span>)
)

app.notFound((c) => c.text("Not Found", 404))
