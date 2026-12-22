import { describe, expect, expectTypeOf, it } from "vitest"
import { z } from "zod"
import { state } from "../src/index.js"
import * as read from "../src/read.js"

const counter = state("counter", { count: 0 })

const CounterSignals = z.object({
  count: z.number()
})

if (false) {
  const request = new Request("http://localhost/save", { method: "POST" })
  // @ts-expect-error "cuont" is not a field of the counter state.
  void read.validate(request, counter, z.object({ cuont: z.number() }))
  const form = state("form", { name: "", _draft: { name: "" } })
  const ReadsLocal = z.object({ name: z.string(), _draft: z.object({ name: z.string() }) })
  // @ts-expect-error Datastar never sends "_draft", so this schema could never pass.
  void read.validate(request, form, ReadsLocal)
  const menu = state("_menu", { open: false })
  // @ts-expect-error Datastar never sends the "_menu" state, so this schema could never pass.
  void read.validate(request, menu, z.object({ open: z.boolean() }))
}

if (false) {
  const request = new Request("http://localhost/checkout")
  const checkout = state("checkout", {
    address: { city: "", _expanded: false },
    items: [{ sku: "", _label: "" }],
    quantity: "",
    delivery: "pickup"
  })
  const city = z.object({ city: z.string() })
  const typo = z.object({ address: z.object({ ctiy: z.string() }) })
  // @ts-expect-error address.ctiy is misspelled
  void read.validate(request, checkout, typo)
  const local = z.object({ address: z.object({ _expanded: z.boolean() }).optional() })
  // @ts-expect-error Datastar filters address._expanded out of the request
  void read.validate(request, checkout, local)
  const rows = z.object({ items: z.array(z.object({ code: z.string() })) })
  // @ts-expect-error items[].code should be items[].sku
  void read.validate(request, checkout, rows)
  // @ts-expect-error only one branch of the union reads the missing field
  void read.validate(request, checkout, z.union([typo, z.object({ address: city })]))
  // @ts-expect-error quantity is sent as text, so use a transform or coerce it
  void read.validate(request, checkout, z.object({ quantity: z.number() }))

  // Subsets, refinements and transforms check the input, not the parsed result.
  void read.validate(
    request,
    checkout,
    z.object({
      address: city.optional(),
      items: z.array(z.object({ _label: z.string() })),
      quantity: z.string().transform(Number),
      delivery: z.enum(["pickup", "ship"])
    })
  )
  void read.validate(request, checkout, z.object({ quantity: z.coerce.number() }))

  type Tree = { name: string; children: Tree[] }
  const tree: z.ZodType<Tree, Tree> = z.lazy(() =>
    z.object({ name: z.string(), children: z.array(tree) })
  )
  const view = state<{ nodes: Tree[] }>()("view", { nodes: [] })
  void read.validate(request, view, z.object({ nodes: z.array(tree) }))

  const line = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("book"), title: z.string() }),
    z.object({ kind: z.literal("gift"), amount: z.number() })
  ])
  const cart = state<{ lines: z.input<typeof line>[] }>()("cart", { lines: [] })
  void read.validate(request, cart, z.object({ lines: z.array(line) }))

  // Each array in a schema union only has to match one of the arrays the field can hold.
  const table = state<{ rows: string[] | number[] }>()("table", { rows: [] })
  const rowsOf = z.union([z.array(z.string()), z.array(z.number())])
  void read.validate(request, table, z.object({ rows: rowsOf }))
  // @ts-expect-error the field never holds booleans
  void read.validate(request, table, z.object({ rows: z.array(z.boolean()) }))
}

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

  it("reads two states from one POST request", async () => {
    const search = state("search", { query: "" })
    const request = new Request("http://localhost/items", {
      method: "POST",
      body: JSON.stringify({ counter: { count: 1 }, search: { query: "ab" } })
    })

    const first = await read.validate(request, counter, CounterSignals)
    const second = await read.validate(request, search, z.object({ query: z.string() }))

    expect(first.issues ?? first.value).toEqual({ count: 1 })
    expect(second.issues ?? second.value).toEqual({ query: "ab" })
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
