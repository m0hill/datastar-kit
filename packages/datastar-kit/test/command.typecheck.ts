// Type-only checks for command(...): params come from the path, input from the schema.
import { z } from "zod"
import { command } from "../src/command.js"
import { client, state } from "../src/ds/index.js"

const form = state("form", { title: "" })

const Rename = command("post", "/issues/:id/rename", {
  state: form,
  input: z.object({ title: z.string() })
})
const Archive = command("post", "/issues/archive")

Rename.at({ id: 1 })
Archive.at()
// @ts-expect-error The path's :id needs a value.
Rename.at({})
// @ts-expect-error The path has no params.
Archive.at({ id: 1 })

// @ts-expect-error The schema reads a field the state does not have.
command("post", "/issues", {
  state: form,
  input: z.object({ name: z.string() })
})

const UpdateIssue = command("patch", "/issues/:id", {
  form: z.object({ status: z.enum(["todo", "done"]).optional() })
})
export const formHandler = (request: Request) =>
  UpdateIssue.handle(request, ({ input }) => {
    const status: "todo" | "done" | undefined = input.status
    return Response.json({ status })
  })
// @ts-expect-error A form field arrives as a string or a File, never a number.
command("post", "/issues", { form: z.object({ count: z.number() }) })

client([], ({ send }, { rename }) => send(rename), { rename: Rename.at({ id: 1 }) })
// @ts-expect-error send takes a bound command, not a URL.
client([], ({ send }) => send("/issues/1/rename"))
