import { defineRule } from "@oxlint/plugins"

// The functions whose function argument runs in the browser.
const clientFunctions = new Set(["client"])
const typePosition = /^TS(?:TypeReference|QualifiedName|TypeQuery|ExpressionWithTypeArguments)$/

/**
 * Reports a `client(...)` function that uses a variable from the server code around it.
 *
 * The function's source is sent to the browser and run there, where server variables do not
 * exist, so such a function fails with a ReferenceError only once a user triggers it. Some
 * bundlers fold a captured constant into the source, so the same code can work on one runtime and
 * fail on another. Server values belong in the `args` object, which is sent as JSON.
 */
export const noServerCaptureRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow server variables inside client() functions, which run in the browser; pass them through args."
    },
    messages: {
      capture:
        "`{{name}}` is a server variable, and this function runs in the browser, where it does not exist. Pass it in the args object: client(states, ({ ... }, { {{name}} }) => ..., { {{name}} }).",
      notInline:
        "Pass an inline arrow function to client(...), so its source can be checked for server variables.",
      serverThis:
        "`this` here is the server's, and this function runs in the browser. Pass what you need in the args object.",
      jsx: "JSX needs the server's JSX runtime, which the browser function does not have. Render the markup on the server instead.",
      dynamicImport:
        "A browser function cannot import modules. Load what it needs in the page, or do the work on the server."
    }
  },
  createOnce(context) {
    const imported = new Set<string>()
    let browserDepth = 0
    let arrowDepth = 0
    let functionDepth = 0
    const bodies = new Set<unknown>()

    return {
      before() {
        imported.clear()
        bodies.clear()
        browserDepth = 0
        arrowDepth = 0
        functionDepth = 0
      },
      ImportDeclaration(node) {
        if (node.source.value !== "datastar-kit") return
        for (const specifier of node.specifiers) {
          if (
            specifier.type === "ImportSpecifier" &&
            specifier.imported.type === "Identifier" &&
            clientFunctions.has(specifier.imported.name)
          ) {
            imported.add(specifier.local.name)
          }
        }
      },
      CallExpression(node) {
        if (node.callee.type !== "Identifier" || !imported.has(node.callee.name)) return
        const fn = node.arguments[1]
        if (fn === undefined) return
        if (fn.type !== "ArrowFunctionExpression" && fn.type !== "FunctionExpression") {
          context.report({ node: fn, messageId: "notInline" })
          return
        }
        bodies.add(fn)
        const scope = context.sourceCode.scopeManager.acquire(fn)
        if (scope === null) return
        for (const reference of scope.through) {
          // Unresolved, or never declared in this file: a browser global such as `document`.
          if (reference.resolved === null || reference.resolved.defs.length === 0) continue
          // Types are erased before the function reaches the browser.
          const parent = reference.identifier.parent
          if (parent !== null && parent !== undefined && typePosition.test(parent.type)) continue
          context.report({
            node: reference.identifier,
            messageId: "capture",
            data: { name: reference.identifier.name }
          })
        }
      },
      ArrowFunctionExpression(node) {
        if (bodies.has(node)) browserDepth += 1
        if (browserDepth > 0 && functionDepth === 0) arrowDepth += 1
      },
      "ArrowFunctionExpression:exit"(node) {
        if (browserDepth > 0 && functionDepth === 0) arrowDepth -= 1
        if (bodies.has(node)) browserDepth -= 1
      },
      FunctionExpression(node) {
        if (bodies.has(node)) browserDepth += 1
        else if (browserDepth > 0) functionDepth += 1
      },
      "FunctionExpression:exit"(node) {
        if (bodies.has(node)) browserDepth -= 1
        else if (browserDepth > 0) functionDepth -= 1
      },
      // A nested function declaration has its own `this`, like a nested function expression.
      FunctionDeclaration() {
        if (browserDepth > 0) functionDepth += 1
      },
      "FunctionDeclaration:exit"() {
        if (browserDepth > 0) functionDepth -= 1
      },
      ThisExpression(node) {
        // Inside arrows only, `this` is whatever it was where client(...) was called: the server's.
        if (browserDepth > 0 && functionDepth === 0 && arrowDepth > 0) {
          context.report({ node, messageId: "serverThis" })
        }
      },
      JSXElement(node) {
        if (browserDepth > 0) context.report({ node, messageId: "jsx" })
      },
      JSXFragment(node) {
        if (browserDepth > 0) context.report({ node, messageId: "jsx" })
      },
      ImportExpression(node) {
        if (browserDepth > 0) context.report({ node, messageId: "dynamicImport" })
      }
    }
  }
})
