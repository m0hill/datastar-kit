import { execFile } from "node:child_process"
import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"
import { z } from "zod"

const root = fileURLToPath(new URL("..", import.meta.url))
const oxlint = path.join(root, "node_modules", ".bin", "oxlint")

const Report = z.object({
  diagnostics: z.array(
    z.object({
      code: z.string(),
      message: z.string(),
      labels: z.array(z.object({ span: z.object({ line: z.number() }) }))
    })
  )
})

// Runs real Oxlint with only this plugin's rule, and returns each report as "line: message".
const lint = async (fixture: string): Promise<string[]> => {
  const dir = await mkdtemp(path.join(tmpdir(), "datastar-kit-lint-"))
  const config = path.join(dir, "oxlintrc.json")
  await writeFile(
    config,
    JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [{ name: "datastar-kit", specifier: path.join(root, "src", "index.ts") }],
      rules: { "datastar-kit/no-server-capture": "error" }
    })
  )
  const { stdout } = await promisify(execFile)(
    oxlint,
    ["-c", config, "-f", "json", path.join(root, "test", "fixtures", fixture)],
    { cwd: root }
  ).catch((error: { stdout?: string }) => ({ stdout: error.stdout ?? "" }))
  return Report.parse(JSON.parse(stdout)).diagnostics.map(
    (diagnostic) =>
      `${diagnostic.labels[0]?.span.line}: ${diagnostic.message.split(". ")[0]?.replace(/\.$/, "")}`
  )
}

describe("datastar-kit/no-server-capture", () => {
  it("reports server variables, opaque functions, JSX, imports and the server's this", async () => {
    expect(await lint("captures.tsx")).toEqual([
      "16: `max` is a server variable, and this function runs in the browser, where it does not exist",
      "16: `props` is a server variable, and this function runs in the browser, where it does not exist",
      "17: `Status` is a server variable, and this function runs in the browser, where it does not exist",
      "17: `limits` is a server variable, and this function runs in the browser, where it does not exist",
      "20: Pass an inline arrow function to client(...), so its source can be checked for server variables",
      "23: JSX needs the server's JSX runtime, which the browser function does not have",
      "26: A browser function cannot import modules",
      "33: `this` here is the server's, and this function runs in the browser",
      "39: `max` is a server variable, and this function runs in the browser, where it does not exist",
      "40: `max` is a server variable, and this function runs in the browser, where it does not exist"
    ])
  })

  it("accepts parameters, locals, args, browser globals, types and a renamed import", async () => {
    expect(await lint("clean.tsx")).toEqual([])
  })
})
