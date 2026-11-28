import { describe, expect, it } from "vitest"
import { inspectDatastarAttributeName } from "./attribute-name.js"

describe("inspectDatastarAttributeName", () => {
  it("classifies canonical names, ignoring keys", () => {
    expect(inspectDatastarAttributeName("data-show")).toEqual({ _tag: "known", name: "data-show" })
    expect(inspectDatastarAttributeName("data-on:click")).toEqual({
      _tag: "known",
      name: "data-on"
    })
  })

  it("suggests the nearest canonical name for likely typos", () => {
    expect(inspectDatastarAttributeName("data-shwo:key")).toEqual({
      _tag: "custom",
      baseName: "data-shwo",
      suggestion: "data-show"
    })
    expect(inspectDatastarAttributeName("data-tooltip")).toEqual({
      _tag: "custom",
      baseName: "data-tooltip",
      suggestion: undefined
    })
  })

  it("flags exactly the names rendering rejects, with rendering's fix", () => {
    expect(inspectDatastarAttributeName("data-on")).toMatchObject({ _tag: "invalid" })
    expect(inspectDatastarAttributeName("data-show:panel")).toMatchObject({ _tag: "invalid" })
    expect(inspectDatastarAttributeName("data-on-click")).toMatchObject({
      _tag: "invalid",
      message: expect.stringContaining("data-on:click")
    })
    expect(inspectDatastarAttributeName("data-on:click__prevent")).toMatchObject({
      _tag: "invalid",
      message: expect.stringContaining("mod(value, { ... })")
    })
  })
})
