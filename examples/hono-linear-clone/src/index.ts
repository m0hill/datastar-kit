import { Hono } from "hono"
import type { AppBindings } from "./app.js"
import { requireUser, signInAsGuest } from "./auth/session.js"
import { database } from "./db/index.js"
import { registerIssuePage } from "./pages/issue.js"
import { registerWorkspacePage } from "./pages/workspace.js"

export { LiveRoom } from "./realtime/hub.js"

const app = new Hono<AppBindings>()

app.use(async (c, next) => {
  c.set("db", database(c.env.DB))
  await next()
})

app.get("/", signInAsGuest)

app.use("/workspace/*", requireUser)
app.use("/workspace", requireUser)
app.use("/projects", requireUser)
app.use("/issues/*", requireUser)

registerWorkspacePage(app)
registerIssuePage(app)

app.notFound((c) => c.text("Not Found", 404))

export default app
