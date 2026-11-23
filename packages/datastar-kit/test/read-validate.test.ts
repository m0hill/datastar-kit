import { describe, expect, expectTypeOf, it } from "vitest"
import { z } from "zod"
import { state } from "../src/ds/index.js"
import * as read from "../src/read.js"

const counter = state("counter", { count: 0 })

const CounterSignals = z.object({
  count: z.number()
})

describe("read.validate", () => {
  it("validates decoded signals with any Standard Schema and infers the output type", async () => {
    const request = new Request("http://localhost/increment", {
      method: "POST",
      body: JSON.stringify({ counter: { count: 1 }, other: { count: "ignored" } })
    })

    const result = await read.validate(request, counter, CounterSignals)

    if (result.issues) throw new Error("expected valid signals")
    expectTypeOf(result.value).toEqualTypeOf<{ count: number }>()
    expect(result.value).toEqual({ count: 1 })
  })

  it("reads the state from the datastar query parameter of a GET", async () => {
    const signals = { counter: { count: 2 }, other: { count: "ignored" } }
    const request = new Request(
      `http://localhost/count?datastar=${encodeURIComponent(JSON.stringify(signals))}`
    )

    await expect(read.validate(request, counter, CounterSignals)).resolves.toEqual({
      value: { count: 2 }
    })
  })

  it("returns validation issues instead of throwing", async () => {
    const request = new Request("http://localhost/increment", {
      method: "POST",
      body: JSON.stringify({ counter: { count: "bad" } })
    })

    const result = await read.validate(request, counter, CounterSignals)

    expect(result.issues).toEqual([expect.objectContaining({ path: ["count"] })])
  })

  it("awaits asynchronous Standard Schema validators", async () => {
    // Any object with a `~standard` property is a schema, so a hand-written one stands in here.
    const Even: Parameters<typeof read.validate>[2] = {
      "~standard": {
        version: 1,
        vendor: "test",
        validate: async (value) =>
          CounterSignals.parse(value).count % 2 === 0
            ? { value: { even: true } }
            : { issues: [{ message: "Count must be even", path: ["count"] }] }
      }
    }
    const request = (count: number) =>
      new Request("http://localhost/increment", {
        method: "POST",
        body: JSON.stringify({ counter: { count } })
      })

    await expect(read.validate(request(2), counter, Even)).resolves.toEqual({
      value: { even: true }
    })
    await expect(read.validate(request(3), counter, Even)).resolves.toEqual({
      issues: [{ message: "Count must be even", path: ["count"] }]
    })
  })

  it("flattens issues into form messages and dot-path field messages", async () => {
    const Signup = z
      .object({
        email: z.string().email("Enter a valid email"),
        address: z.object({ city: z.string().min(1, "Enter a city") }),
        tags: z.array(z.string().min(1, "Tags cannot be empty")),
        password: z.string(),
        confirm: z.string()
      })
      .refine((input) => input.password === input.confirm, "Passwords must match")
    const request = new Request("http://localhost/signup", {
      method: "POST",
      body: JSON.stringify({
        signup: {
          email: "ada@example.com",
          address: { city: "" },
          tags: ["ok", ""],
          password: "one",
          confirm: "two"
        }
      })
    })
    const signup = state("signup", {
      email: "",
      address: { city: "" },
      tags: [""],
      password: "",
      confirm: ""
    })

    const result = await read.validate(request, signup, Signup)
    if (!result.issues) throw new Error("expected issues")

    expect(read.flattenIssues(result.issues)).toEqual({
      form: ["Passwords must match"],
      fields: { "address.city": ["Enter a city"], "tags.1": ["Tags cannot be empty"] }
    })
  })

  it("reads { key } path segments like plain keys, and an empty path as form-wide", () => {
    const issues = [
      { message: "Enter a title", path: [{ key: "post" }, { key: "title" }] },
      { message: "Too long", path: ["post", "title"] },
      { message: "Try again later", path: [] }
    ]

    expect(read.flattenIssues(issues)).toEqual({
      form: ["Try again later"],
      fields: { "post.title": ["Enter a title", "Too long"] }
    })
  })

  it("reports a request that sent none of the state's signals instead of using defaults", async () => {
    const Defaulted = z.object({ count: z.number().default(0) })
    const request = new Request("http://localhost/increment", {
      method: "POST",
      body: JSON.stringify({ other: { count: 1 } })
    })

    const result = await read.validate(request, counter, Defaulted)

    expect(result.issues).toHaveLength(1)
  })

  it("rejects a schema that reads a field the state lacks", async () => {
    const request = new Request("http://localhost/increment", {
      method: "POST",
      body: JSON.stringify({ counter: { count: 1 } })
    })
    const Misspelled = z.object({ cuont: z.number() })

    // @ts-expect-error "cuont" is not a field of the counter state.
    const result = await read.validate(request, counter, Misspelled)

    expect(result.issues).toEqual([expect.objectContaining({ path: ["cuont"] })])
  })

  it("rejects a schema that reads a field the browser never sends", async () => {
    const form = state("form", { name: "", _errors: { name: "" } })
    const request = new Request("http://localhost/save", {
      method: "POST",
      body: JSON.stringify({ form: { name: "Ada" } })
    })
    const ReadsLocal = z.object({ name: z.string(), _errors: z.object({ name: z.string() }) })

    // @ts-expect-error Datastar never sends "_errors", so this schema could never pass.
    const result = await read.validate(request, form, ReadsLocal)

    expect(result.issues).toEqual([expect.objectContaining({ path: ["_errors"] })])
  })

  it("still throws decode errors before validation runs", async () => {
    const request = new Request("http://localhost/increment", {
      method: "POST",
      body: "not json"
    })

    await expect(read.validate(request, counter, CounterSignals)).rejects.toBeInstanceOf(
      read.SignalParseError
    )
  })
})
