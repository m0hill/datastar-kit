import { Effect, Layer, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { read as kitRead, state } from "datastar-kit"
import { describe, expect, it } from "vitest"
import { read } from "../src/index.js"

const signup = state("signup", { email: "", address: { city: "" } })

const Signup = Schema.Struct({
  email: Schema.String.check(Schema.isPattern(/@/, { message: "Enter a valid email" })),
  address: Schema.Struct({ city: Schema.NonEmptyString })
})

// Runs one route through `HttpRouter.toWebHandler`, the same path an Effect app takes on Workers.
const serve = <R extends HttpRouter.HttpRouter | HttpRouter.Request<"Error", unknown>>(
  route: Layer.Layer<never, never, R>
) => HttpRouter.toWebHandler(route, { disableLogger: true }).handler

const decodeRoute = (method: "GET" | "POST") =>
  HttpRouter.add(
    method,
    "/signup",
    read.decode(signup, Signup).pipe(
      Effect.map((value) => HttpServerResponse.jsonUnsafe({ value })),
      Effect.catchTags({
        SchemaError: (error) =>
          Effect.succeed(
            HttpServerResponse.jsonUnsafe({ errors: kitRead.flattenIssues(read.issues(error)) })
          ),
        SignalReadError: (error) =>
          Effect.succeed(HttpServerResponse.text(error.cause.constructor.name, { status: 400 }))
      })
    )
  )

if (false) {
  // @ts-expect-error "emial" is not a field of the signup state.
  void read.decode(signup, Schema.Struct({ emial: Schema.String }))
  const nested = Schema.Struct({ address: Schema.Struct({ ctiy: Schema.String }) })
  // @ts-expect-error address.ctiy is misspelled
  void read.decode(signup, nested)
  const draft = state("draft", { title: "", _local: "" })
  // @ts-expect-error Datastar never sends "_local", so this schema could never pass.
  void read.decode(draft, Schema.Struct({ title: Schema.String, _local: Schema.String }))
  const menu = state("_menu", { open: false })
  // @ts-expect-error Datastar never sends a state whose name starts with "_".
  void read.decode(menu, Schema.Struct({ open: Schema.Boolean }))
}

const valid = { email: "ada@example.com", address: { city: "London" } }
const sent = { signup: valid }

describe("read.decode", () => {
  it("decodes signals from the datastar query parameter of a GET", async () => {
    const handler = serve(decodeRoute("GET"))
    const query = new URLSearchParams({ datastar: JSON.stringify(sent) })
    const response = await handler(new Request(`http://localhost/signup?${query}`))

    expect(await response.json()).toEqual({ value: valid })
  })

  it("reports every invalid field, grouped by dot path", async () => {
    const handler = serve(decodeRoute("POST"))
    const response = await handler(
      new Request("http://localhost/signup", {
        method: "POST",
        body: JSON.stringify({ signup: { email: "ada", address: { city: "" } } })
      })
    )

    expect(await response.json()).toEqual({
      errors: {
        form: [],
        fields: {
          email: ["Enter a valid email"],
          "address.city": [expect.any(String)]
        }
      }
    })
  })

  it.each([
    ["not JSON", "not json", kitRead.SignalParseError.name],
    ["not a JSON object", "[]", kitRead.SignalShapeError.name]
  ])(
    "fails with SignalReadError carrying datastar-kit's error when the payload is %s",
    async (_, body, errorName) => {
      const handler = serve(decodeRoute("POST"))
      const response = await handler(
        new Request("http://localhost/signup", { method: "POST", body })
      )

      expect(response.status).toBe(400)
      expect(await response.text()).toBe(errorName)
    }
  )

  it("answers 400 when a route leaves SignalReadError unhandled", async () => {
    const handler = serve(
      HttpRouter.add(
        "POST",
        "/signup",
        Effect.map(read.decode(signup, Signup), () => HttpServerResponse.empty())
      )
    )
    const response = await handler(
      new Request("http://localhost/signup", { method: "POST", body: "not json" })
    )

    expect(response.status).toBe(400)
  })

  it("reads a body that something else already read", async () => {
    const handler = serve(
      HttpRouter.add(
        "POST",
        "/signup",
        Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest
          const text = yield* request.text
          const raw = yield* read.signals
          const decoded = yield* read.decode(signup, Signup)
          return HttpServerResponse.jsonUnsafe({ text, raw, decoded })
        })
      )
    )
    const body = JSON.stringify(sent)
    const response = await handler(new Request("http://localhost/signup", { method: "POST", body }))

    expect(await response.json()).toEqual({ text: body, raw: sent, decoded: valid })
  })
})
