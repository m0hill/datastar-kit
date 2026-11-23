import { describe, expect, expectTypeOf, it } from "vitest"
import { datastarAttributeDefinitions } from "../src/ds/attribute-metadata.js"
import type { DatastarAttributes } from "../src/ds/attribute-types.js"
import { renderToString, state, type SignalFilter } from "../src/index.js"

const form = state("form", { email: "", errors: { email: "" } })

describe("signal filter attributes", () => {
  it("render a filter of refs and states the same way in every filter attribute", () => {
    const filter = { include: form, exclude: [form.refs.errors.email] }
    const filterAttributes = datastarAttributeDefinitions
      .filter((definition) => "signalFilterValue" in definition)
      .map(({ name }) => [name, filter])
    const rendered = renderToString(<div {...Object.fromEntries(filterAttributes)} />)
    const values = [...rendered.matchAll(/="([^"]*)"/g)].map(([, value]) => value)

    expect(values).toHaveLength(filterAttributes.length)
    expect(new Set(values).size).toBe(1)
    // A ref left unresolved would render as its value, `$form.errors.email`.
    expect(values[0]).not.toContain("$form")
  })
})

// Attributes whose type takes a filter must be flagged in the metadata, or their refs and states
// render unresolved. Keyed forms such as `data-persist:key` share their attribute's flag.
type FilterTypedAttributes = {
  [Name in keyof DatastarAttributes]-?: SignalFilter extends NonNullable<DatastarAttributes[Name]>
    ? Name extends `${string}:${string}`
      ? never
      : Name
    : never
}[keyof DatastarAttributes]

type FilterFlaggedAttributes = Extract<
  (typeof datastarAttributeDefinitions)[number],
  { readonly signalFilterValue: true }
>["name"]

expectTypeOf<FilterTypedAttributes>().toEqualTypeOf<FilterFlaggedAttributes>()
