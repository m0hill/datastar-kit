import { describe, expect, it } from "vitest"
import { lint } from "./lint.ts"

// The first sentence of each report: what is wrong, without the fix.
const problems = async (fixture: string): Promise<string[]> =>
  (await lint("no-server-capture", fixture)).map(
    (report) => report.split(". ")[0]?.replace(/\.$/, "") ?? report
  )

describe("datastar-kit/no-server-capture", () => {
  it("reports server variables, opaque functions, JSX, imports and the server's this", async () => {
    expect(await problems("no-server-capture.tsx")).toEqual([
      "16: `max` is a server variable, and this function runs in the browser, where it does not exist",
      "16: `props` is a server variable, and this function runs in the browser, where it does not exist",
      "17: `Status` is a server variable, and this function runs in the browser, where it does not exist",
      "17: `limits` is a server variable, and this function runs in the browser, where it does not exist",
      "20: Pass an inline arrow function to client(...), so its source can be checked for server variables",
      "23: JSX needs the server's JSX runtime, which the browser function does not have",
      "26: A browser function cannot import modules",
      "33: `this` here is the server's, and this function runs in the browser",
      "39: `max` is a server variable, and this function runs in the browser, where it does not exist",
      "40: `max` is a server variable, and this function runs in the browser, where it does not exist",
      "41: `max` is a server variable, and this function runs in the browser, where it does not exist",
      "42: Pass an inline arrow function to client(...), so its source can be checked for server variables"
    ])
  })

  it("accepts parameters, locals, args, browser globals, types and a renamed import", async () => {
    expect(await problems("no-server-capture-clean.tsx")).toEqual([])
  })
})
