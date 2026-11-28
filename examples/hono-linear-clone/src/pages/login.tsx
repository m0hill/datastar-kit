import { mod, post, read, reply, state } from "datastar-kit"
import { z } from "zod"
import { Field, pageHead, type App } from "../app.js"
import { createSession, getCurrentUser, sessionCookie } from "../auth/session.js"
import { authenticate } from "../db/users.js"

const loginSchema = z.object({
  username: z.string().trim().min(3, "Use at least 3 characters"),
  password: z.string().min(1, "Enter your password")
})

const login = state("login", {
  username: "",
  password: ""
})

const LoginPage = () => (
  <main
    class="min-h-screen grid place-items-center p-4 bg-bg"
    data-signals={login}
  >
    <section class="w-full max-w-96 bg-surface border border-border p-6 flex flex-col gap-5 shadow-[0_4px_20px_rgba(0,0,0,0.35)]">
      <div class="flex items-center gap-2 border-b border-border pb-4">
        <span class="text-xs text-fg-muted select-none">›</span>
        <h1 class="text-xs font-semibold tracking-wider uppercase text-fg">
          Linear System / Login
        </h1>
      </div>
      <form
        class="flex flex-col gap-4"
        data-on:submit={mod(post("/login"), { prevent: true })}
      >
        <Field
          label="Username"
          error={login.errors.username}
        >
          <input
            class="field"
            autocomplete="username"
            placeholder="Enter username"
            data-bind={login.refs.username}
          />
        </Field>
        <Field
          label="Password"
          error={login.errors.password}
        >
          <input
            class="field"
            type="password"
            autocomplete="current-password"
            placeholder="Enter password"
            data-bind={login.refs.password}
          />
        </Field>
        <small
          class="text-danger text-[13px] font-medium min-h-4"
          data-text={login.errors._form}
        ></small>
        <button
          type="submit"
          class="btn-primary mt-1 py-2.5"
        >
          Proceed Securely
        </button>
      </form>
      <div class="pt-4 border-t border-border-subtle text-center">
        <a
          href="/signup"
          class="text-fg-secondary text-[13px] font-medium hover:text-link hover:underline transition-colors"
        >
          Create Workspace
        </a>
      </div>
    </section>
  </main>
)

export const registerLoginPage = (app: App) => {
  app.get("/", async (c) =>
    (await getCurrentUser(c)) === null ? c.redirect("/login") : c.redirect("/workspace")
  )

  app.get("/login", async (c) => {
    if ((await getCurrentUser(c)) !== null) {
      return c.redirect("/workspace")
    }

    return reply.page(<LoginPage />, { title: "Sign in · Linear clone", head: pageHead })
  })

  app.post("/login", async (c) => {
    const result = await read.validate(c.req.raw, login, loginSchema)
    if (result.issues) return reply.signals(login.invalid(result.issues))
    const user = await authenticate(result.value)
    if (user === null) {
      return reply.signals(login.invalid([{ message: "Username or password is incorrect" }]))
    }

    return reply.navigate(
      "/workspace",
      {},
      { headers: { "set-cookie": sessionCookie(await createSession(user.id)) } }
    )
  })
}
