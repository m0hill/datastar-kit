import { describe, expect, expectTypeOf, it } from "vitest"
import { z } from "zod"
import { command, CommandRequestError } from "../src/command.js"
import { del, state } from "../src/index.js"

const titleForm = state("titleForm", { title: "" })

const RenameIssue = command("post", "/workspaces/:workspace/issues/:id/rename", {
  state: titleForm,
  input: z.object({ title: z.string().trim().min(1, "Name the issue") })
})

const ArchiveIssue = command("delete", "/issues/:id")

const post = (url: string, signals: unknown, method: "POST" | "PUT" = "POST") =>
  new Request(`http://localhost${url}`, { method, body: JSON.stringify(signals) })

const sse = (response: Response) => response.text()

describe("command(...).at", () => {
  it("encodes each param as one path segment", () => {
    expect(RenameIssue.at({ workspace: "acme co", id: 7 }).url).toBe(
      "/workspaces/acme%20co/issues/7/rename"
    )
    expect(ArchiveIssue.at({ id: "a/b?c#d" }).url).toBe("/issues/a%2Fb%3Fc%23d")
  })

  it("rejects a param that does not fill its path segment", () => {
    expect(() => command("post", "/files/:id.json")).toThrow(":id.json is not a valid name")
  })

  it("sends no signals for a command without a state", () => {
    expect(ArchiveIssue.at({ id: 3 }).toDatastarExpression()).toBe(
      del("/issues/3", { filterSignals: { include: /(?!)/ } }).toDatastarExpression()
    )
  })

  it("travels to a client(...) function as its plain target", () => {
    expect(JSON.parse(JSON.stringify(ArchiveIssue.at({ id: 3 })))).toEqual({
      method: "delete",
      url: "/issues/3",
      include: "(?!)",
      contentType: "json"
    })
  })
})

describe("command(...).handle", () => {
  it("passes decoded params and validated input to the handler", async () => {
    const response = await RenameIssue.handle(
      post("/workspaces/acme%20co/issues/7/rename", { titleForm: { title: "  Fix login " } }),
      ({ params, input }) => {
        expectTypeOf(params).toEqualTypeOf<{ readonly workspace: string; readonly id: string }>()
        expectTypeOf(input).toEqualTypeOf<{ title: string }>()
        return Response.json({ params, input })
      }
    )
    expect(await response.json()).toEqual({
      params: { workspace: "acme co", id: "7" },
      input: { title: "Fix login" }
    })
  })

  it("replies with the state's validation messages without running the handler", async () => {
    let ran = false
    const response = await RenameIssue.handle(
      post("/workspaces/a/issues/7/rename", { titleForm: { title: " " } }),
      () => {
        ran = true
        return new Response()
      }
    )
    expect(ran).toBe(false)
    expect(await sse(response)).toContain('"_errors":{"title":"Name the issue"')
  })

  it("answers a malformed param escape with an empty 400, without running the handler", async () => {
    let ran = false
    const response = await ArchiveIssue.handle(
      new Request("http://localhost/issues/%E0", { method: "DELETE" }),
      () => {
        ran = true
        return new Response()
      }
    )

    expect(response.status).toBe(400)
    expect(ran).toBe(false)
  })

  it("matches a path under a base path, such as an app mounted at /app", async () => {
    const response = await ArchiveIssue.handle(
      new Request("http://localhost/app/issues/3", { method: "DELETE" }),
      ({ params }) => Response.json(params)
    )
    expect(await response.json()).toEqual({ id: "3" })
  })

  it("throws when registered under another method or path", async () => {
    const run = () => new Response()
    await expect(
      RenameIssue.handle(post("/workspaces/a/issues/7/rename", {}, "PUT"), run)
    ).rejects.toThrow(CommandRequestError)
    await expect(RenameIssue.handle(post("/issues/7/rename", {}), run)).rejects.toThrow(
      "is not the command POST /workspaces/:workspace/issues/:id/rename"
    )
  })
})

describe("form commands", () => {
  const UpdateIssue = command("patch", "/issues/:id", {
    form: z.object({
      status: z.enum(["todo", "done"]),
      labels: z.array(z.string()).optional()
    })
  })

  const form = (url: string, fields: readonly (readonly [string, string | File])[]) => {
    const body = new FormData()
    for (const [name, value] of fields) body.append(name, value)
    return new Request(`http://localhost${url}`, { method: "PATCH", body })
  }

  it("validates the fields, with a repeated field as a list", async () => {
    const response = await UpdateIssue.handle(
      form("/issues/7", [
        ["status", "done"],
        ["labels", "bug"],
        ["labels", "ui"]
      ]),
      ({ input }) => Response.json(input)
    )
    expect(await response.json()).toEqual({ status: "done", labels: ["bug", "ui"] })
  })

  it("passes a file field through as a File", async () => {
    const Upload = command("post", "/issues/:id/attachments", {
      form: z.object({ file: z.instanceof(File) })
    })
    const body = new FormData()
    body.append("file", new File(["hello"], "notes.txt", { type: "text/plain" }))
    const response = await Upload.handle(
      new Request("http://localhost/issues/7/attachments", { method: "POST", body }),
      async ({ input }) => Response.json({ name: input.file.name, text: await input.file.text() })
    )
    expect(await response.json()).toEqual({ name: "notes.txt", text: "hello" })
  })

  it("answers an invalid form with an empty 400, without running the handler", async () => {
    let ran = false
    const response = await UpdateIssue.handle(form("/issues/7", [["status", "lost"]]), () => {
      ran = true
      return new Response()
    })
    expect([response.status, ran]).toEqual([400, false])
  })
})
