import { mod, post, read, reply, state } from "datastar-kit"
import { z } from "zod"
import { Field, pageHead, type App } from "../app.js"
import { createSession, getCurrentUser, sessionCookie } from "../auth/session.js"
import { createUser } from "../db/users.js"

const signupSchema = z.object({
  name: z.string().trim().min(2, "Enter your name"),
  username: z
    .string()
    .trim()
    .min(3, "Use at least 3 characters")
    .max(24, "Keep it under 24 characters")
    .regex(/^[a-z0-9_-]+$/i, "Use letters, numbers, underscores, or dashes"),
  password: z.string().min(8, "Use at least 8 characters")
})

const signup = state("signup", {
  name: "",
  username: "",
  password: ""
})

const SignupPage = () => (
  <main
    class="min-h-screen grid place-items-center p-4 bg-bg"
    data-signals={signup}
  >
    <section class="w-full max-w-96 bg-surface border border-border p-6 flex flex-col gap-5 shadow-[0_4px_20px_rgba(0,0,0,0.35)]">
      <div class="flex items-center gap-2 border-b border-border pb-4">
        <span class="text-xs text-fg-muted select-none">›</span>
        <h1 class="text-xs font-semibold tracking-wider uppercase text-fg">
          Linear System / Register
        </h1>
      </div>
      <form
        class="flex flex-col gap-4"
        data-on:submit={mod(post("/signup"), { prevent: true })}
      >
        <Field
          label="Name"
          error={signup.errors.name}
        >
          <input
            class="field"
            autocomplete="name"
            placeholder="Your name"
            data-bind={signup.refs.name}
          />
        </Field>
        <Field
          label="Username"
          error={signup.errors.username}
        >
          <input
            class="field"
            autocomplete="username"
            placeholder="Choose a username"
            data-bind={signup.refs.username}
          />
        </Field>
        <Field
          label="Password"
          error={signup.errors.password}
        >
          <input
            class="field"
            type="password"
            autocomplete="new-password"
            placeholder="Create a password"
            data-bind={signup.refs.password}
          />
        </Field>
        <small
          class="text-danger text-[13px] font-medium min-h-4"
          data-text={signup.errors._form}
        ></small>
        <button
          type="submit"
          class="btn-primary mt-1 py-2.5"
        >
          Initialize Instance
        </button>
      </form>
      <div class="pt-4 border-t border-border-subtle text-center">
        <a
          href="/login"
          class="text-fg-secondary text-[13px] font-medium hover:text-link hover:underline transition-colors"
        >
          Login Session
        </a>
      </div>
    </section>
  </main>
)

export const registerSignupPage = (app: App) => {
  app.get("/signup", async (c) => {
    if ((await getCurrentUser(c)) !== null) {
      return c.redirect("/workspace")
    }

    return reply.page(<SignupPage />, { title: "Create account · Linear clone", head: pageHead })
  })

  app.post("/signup", async (c) => {
    const result = await read.validate(c.req.raw, signup, signupSchema)
    if (result.issues) return reply.signals(signup.invalid(result.issues))
    const user = await createUser(result.value)
    if (user === null) {
      return reply.signals(
        signup.invalid([{ message: "That username is already taken", path: ["username"] }])
      )
    }

    return reply.navigate(
      "/workspace",
      {},
      { headers: { "set-cookie": sessionCookie(await createSession(user.id)) } }
    )
  })
}
