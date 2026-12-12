import { serve } from "@hono/node-server"
import { Hono } from "hono"
import { z } from "zod"
import { endpoint, event, reply, state, mod } from "datastar-kit"

const DATASTAR_RUNTIME =
  "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"

const signup = state("signup", { name: "", email: "" })

const register = endpoint("POST", "/signup", signup)

const Signup = z.object({
  name: z.string().trim().min(2, "Enter your name"),
  email: z.email("Enter a valid email address")
})

const app = new Hono()

app.get("/", () =>
  reply.page(
    <main>
      <h1>Signup</h1>
      <form
        data-signals={signup}
        data-on:submit={mod(register.action(), { prevent: true })}
      >
        <p>
          <label>
            Name
            <br />
            <input
              name="name"
              data-bind={signup.refs.name}
            />
          </label>
          <br />
          <small
            style="display: none; color: crimson"
            data-show={signup.errors.name}
            data-text={signup.errors.name}
          ></small>
        </p>

        <p>
          <label>
            Email
            <br />
            <input
              name="email"
              data-bind={signup.refs.email}
            />
          </label>
          <br />
          <small
            style="display: none; color: crimson"
            data-show={signup.errors.email}
            data-text={signup.errors.email}
          ></small>
        </p>
        <small
          style="display: none; color: crimson"
          data-show={signup.errors._form}
          data-text={signup.errors._form}
        ></small>

        <button type="submit">Create account</button>
      </form>
      <p id="result"></p>
    </main>,
    {
      title: "Datastar form validation",
      head: (
        <script
          type="module"
          src={DATASTAR_RUNTIME}
        />
      )
    }
  )
)

app.on(register.method, register.path, async (c) => {
  const result = await register.validate(c.req.raw, Signup)

  if (result.issues) {
    return reply.stream([
      event.signals(signup.invalid(result.issues)),
      event.patch(<p id="result">Please fix the form.</p>)
    ])
  }

  return reply.stream([
    event.signals(signup.reset()),
    event.patch(
      <p id="result">
        Thanks {result.value.name}, check {result.value.email}.
      </p>
    )
  ])
})

const port = Number(process.env.PORT ?? "3000")
serve({ fetch: app.fetch, port }, () => {
  console.log(`Hono form validation listening on http://localhost:${port}`)
})
