import { expect, expectTypeOf, it } from "vitest"
import { z } from "zod"
import { endpoint, mod, post, reply, state, UnplacedSignalError } from "../src/index.js"

const comment = state("comment", { body: "", _preview: false })
const add = endpoint("POST", "/issues/:id/comments", comment)
const save = endpoint("PATCH", "/draft", comment)

if (false) {
  // @ts-expect-error The route needs its issue id.
  add.action()
  // @ts-expect-error Both path parameters are required.
  endpoint("POST", "/:team/issues/:id", comment).url({ id: 1 })
  // @ts-expect-error A static route has no parameters.
  save.action({ id: 1 })
  // @ts-expect-error Local states are never sent.
  endpoint("POST", "/save", state("_local", { name: "" }))
  // @ts-expect-error The schema must read a field of comment.
  void add.validate(new Request("https://example.org"), z.object({ text: z.string() }))
  // @ts-expect-error The browser omits _preview.
  void add.validate(new Request("https://example.org"), z.object({ _preview: z.boolean() }))
}

it("shares the router path and encodes each value once for the Datastar action", () => {
  expectTypeOf(add.path).toEqualTypeOf<"/issues/:id/comments">()
  expectTypeOf(add.method).toEqualTypeOf<"POST">()
  expect(add.url({ id: 0 })).toBe("/issues/0/comments")
  expect(add.action({ id: "a/b ?#%" }).toDatastarExpression()).toBe(
    post("/issues/a%2Fb%20%3F%23%25/comments").toDatastarExpression()
  )
  expect(save.action().toDatastarExpression()).toBe('@patch("/draft")')
})

it("rejects ambiguous routes and values that change the path structure", () => {
  for (const id of ["", ".", ".."]) expect(() => add.url({ id })).toThrow(":id")
  for (const path of ["//host", "/:id?", "/:id{[0-9]+}", "/items/*"] as const) {
    expect(() => endpoint("POST", path, comment)).toThrow("local path")
  }
})

it("checks the action's input even when there is no data-bind on the page", () => {
  const form = <form data-on:submit={mod(add.action({ id: 5 }), { prevent: true })} />
  expect(() => reply.page(form)).toThrow(UnplacedSignalError)
  expect(reply.page(<main data-signals={comment}>{form}</main>).ok).toBe(true)
})

it("validates only the declared state and preserves the schema output", async () => {
  const request = new Request("https://example.org/issues/5/comments", {
    method: add.method,
    body: JSON.stringify({ comment: { body: " Hello " }, search: { q: "x" } })
  })
  const result = await add.validate(
    request,
    z.object({ body: z.string().trim() }).transform((x) => x.body)
  )
  if (result.issues) throw new Error("expected a comment")
  expectTypeOf(result.value).toEqualTypeOf<string>()
  expect(result).toEqual({ value: "Hello" })
})
