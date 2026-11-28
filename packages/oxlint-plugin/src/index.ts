import { eslintCompatPlugin } from "@oxlint/plugins"
import { attributeNamesRule } from "./attribute-names.ts"
import { htmlNestingRule } from "./html-nesting.ts"
import { noServerCaptureRule } from "./no-server-capture.ts"

/**
 * Lint rules for datastar-kit apps, for Oxlint's `jsPlugins` or ESLint's `plugins`.
 *
 * Each rule catches a mistake that renders without an error and then fails in the browser:
 *
 * - `no-server-capture`: a `client(...)` function that uses a server variable.
 * - `html-nesting`: JSX nesting the HTML parser rewrites, such as a `<div>` inside a `<p>`.
 * - `attribute-names`: a misspelled Datastar or ARIA attribute, or a Datastar name Datastar would
 *   ignore or misread.
 */
const plugin = eslintCompatPlugin({
  meta: { name: "datastar-kit" },
  rules: {
    "attribute-names": attributeNamesRule,
    "html-nesting": htmlNestingRule,
    "no-server-capture": noServerCaptureRule
  }
})

export default plugin
