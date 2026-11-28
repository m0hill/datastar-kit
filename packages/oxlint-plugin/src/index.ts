import { eslintCompatPlugin } from "@oxlint/plugins"
import { noServerCaptureRule } from "./no-server-capture.ts"

/**
 * Lint rules for datastar-kit apps, for Oxlint's `jsPlugins` or ESLint's `plugins`.
 *
 * `no-server-capture` reports a `client(...)` function that uses a server variable, which would
 * fail in the browser.
 */
const plugin = eslintCompatPlugin({
  meta: { name: "datastar-kit" },
  rules: { "no-server-capture": noServerCaptureRule }
})

export default plugin
