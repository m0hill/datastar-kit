import { describe, expect, it } from "vitest"
import { action, ActionNameError } from "../src/index.js"

describe("expression builders", () => {
  it("rejects custom action names Datastar cannot call", () => {
    expect(() => action("bad-action")).toThrow(ActionNameError)
    expect(() => action("bad-action")).toThrow('such as "badAction"')
  })
})
