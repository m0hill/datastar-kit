import { describe, expect, expectTypeOf, it } from "vitest"
import { z } from "zod"
import { command, CommandRequestError } from "../src/command.js"
import { client, del, post as postAction, state } from "../src/index.js"
import { renderToString } from "../src/html.js"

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
  it("binds encoded params and sends only the command's state", () => {
    const bound = RenameIssue.at({ workspace: "acme co", id: 7 })
    expect(bound.url).toBe("/workspaces/acme%20co/issues/7/rename")
    expect(bound.toDatastarExpression()).toBe(
      postAction("/workspaces/acme%20co/issues/7/rename", {
        filterSignals: { include: titleForm }
      }).toDatastarExpression()
    )
  })

  it("rejects a param that does not fill its path segment", () => {
    expect(() => command("post", "/files/:id.json")).toThrow(":id.json is not a valid name")
    expect(() => command("post", "/routes/:from-:to")).toThrow(":from-:to is not a valid name")
  })

  it("sends no signals for a command without a state", () => {
    expect(ArchiveIssue.at({ id: 3 }).toDatastarExpression()).toBe(
      del("/issues/3", { filterSignals: { include: /(?!)/ } }).toDatastarExpression()
    )
  })

  it("travels to a client(...) function as its plain target", () => {
    const html = renderToString(
      <button
        type="button"
        data-on:click={client([], ({ send }, { archive }) => send(archive), {
          archive: ArchiveIssue.at({ id: 3 })
        })}
      />
    )
    const args = /JSON\.parse\(decodeURIComponent\(&quot;([^&]*)&quot;\)\)/.exec(html)?.[1] ?? ""
    expect(JSON.parse(decodeURIComponent(args))).toEqual({
      archive: { method: "delete", url: "/issues/3", include: "(?!)", contentType: "json" }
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

  const form = (url: string, fields: readonly (readonly [string, string])[]) => {
    const body = new FormData()
    for (const [name, value] of fields) body.append(name, value)
    return new Request(`http://localhost${url}`, { method: "PATCH", body })
  }

  it("sends the closest form's fields instead of signals", () => {
    expect(UpdateIssue.at({ id: 7 }).toDatastarExpression()).toBe(
      '@patch("/issues/7", {contentType: "form"})'
    )
  })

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

  it("answers an invalid form with an empty 400, without running the handler", async () => {
    let ran = false
    const response = await UpdateIssue.handle(form("/issues/7", [["status", "lost"]]), () => {
      ran = true
      return new Response()
    })
    expect([response.status, ran]).toEqual([400, false])
  })
})
