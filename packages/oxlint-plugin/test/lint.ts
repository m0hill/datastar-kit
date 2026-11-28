import { execFile } from "node:child_process"
import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"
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

/** Runs real Oxlint with one of this plugin's rules on a fixture, and returns each report as "line: message". */
export const lint = async (rule: string, fixture: string): Promise<string[]> => {
  const dir = await mkdtemp(path.join(tmpdir(), "datastar-kit-lint-"))
  const config = path.join(dir, "oxlintrc.json")
  await writeFile(
    config,
    JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [{ name: "datastar-kit", specifier: path.join(root, "src", "index.ts") }],
      rules: { [`datastar-kit/${rule}`]: "error" }
    })
  )
  const { stdout } = await promisify(execFile)(
    oxlint,
    ["-c", config, "-f", "json", path.join(root, "test", "fixtures", fixture)],
    { cwd: root }
  ).catch((error: { stdout?: string }) => ({ stdout: error.stdout ?? "" }))
  return Report.parse(JSON.parse(stdout)).diagnostics.map(
    (diagnostic) => `${diagnostic.labels[0]?.span.line}: ${diagnostic.message}`
  )
}
