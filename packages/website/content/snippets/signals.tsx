const signup = state("signup", { email: "", _joined: false })

const SignupInput = z.object({ email: z.email("Enter a valid email") })

const SignupForm = () => (
  <form
    data-signals={signup}
    data-on:submit={mod(post("/signup"), { prevent: true })}
  >
    <input data-bind={signup.refs.email} />
    <small data-text={signup.errors.email} />
    <small data-text={signup.errors._form} />
    <button type="submit">Join</button>
    <p data-show={signup.refs._joined}>You're on the list.</p>
  </form>
)

app.post("/signup", async (c) => {
  const result = await read.validate(c.req.raw, signup, SignupInput)
  if (result.issues) {
    return reply.stream([
      event.signals(signup.invalid(result.issues)),
      event.signals(signup.patch({ _joined: false }))
    ])
  }

  await db.subscribers.insert(result.value.email)
  return reply.signals(signup.reset({ _joined: true }))
})
