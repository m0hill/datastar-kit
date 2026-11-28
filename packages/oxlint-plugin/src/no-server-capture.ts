import { defineRule, type ESTree } from "@oxlint/plugins"

type Node = ESTree.Node

const clientFunctions = new Set(["client"])
const isFunctionNode = (node: Node): boolean =>
  node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression"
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
        "`{{name}}` is a server variable, and this function runs in the browser, where it does not exist. Pass it in the args object: client(({ ... }, { {{name}} }) => ..., { {{name}} }).",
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
    const namespaces = new Set<string>()
    const bodies = new Set<unknown>()

    // The client(...) function a node sits in, if any.
    const browserBody = (node: Node): Node | undefined => {
      for (let current = node.parent; current != null; current = current.parent) {
        if (bodies.has(current)) return current
      }
      return undefined
    }

    // Inside arrows only, `this` is whatever it was where client(...) was called: the server's.
    // The nearest non-arrow function, including the client(...) function itself, has its own.
    const usesServerThis = (node: Node): boolean => {
      for (let current = node.parent; current != null; current = current.parent) {
        if (current.type === "ArrowFunctionExpression") {
          if (bodies.has(current)) return true
        } else if (
          current.type === "FunctionExpression" ||
          current.type === "FunctionDeclaration"
        ) {
          return false
        }
      }
      return false
    }

    // `client(...)` under any local name, or `ns.client(...)` through a namespace import.
    const isClientCall = (callee: Node): boolean => {
      if (callee.type === "Identifier") return imported.has(callee.name)
      return (
        callee.type === "MemberExpression" &&
        !callee.computed &&
        callee.object.type === "Identifier" &&
        namespaces.has(callee.object.name) &&
        callee.property.type === "Identifier" &&
        clientFunctions.has(callee.property.name)
      )
    }

    return {
      before() {
        imported.clear()
        namespaces.clear()
        bodies.clear()
      },
      ImportDeclaration(node) {
        if (node.source.value !== "datastar-kit") return
        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportNamespaceSpecifier") namespaces.add(specifier.local.name)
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
        if (!isClientCall(node.callee)) return
        // client(fn, args?) or client(states, fn, args?).
        const [first, second] = node.arguments
        const fn =
          first?.type === "ArrayExpression" || (second !== undefined && isFunctionNode(second))
            ? second
            : first
        if (fn === undefined) return
        if (!isFunctionNode(fn)) {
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
      ThisExpression(node) {
        if (usesServerThis(node)) context.report({ node, messageId: "serverThis" })
      },
      JSXElement(node) {
        if (browserBody(node) !== undefined) context.report({ node, messageId: "jsx" })
      },
      JSXFragment(node) {
        if (browserBody(node) !== undefined) context.report({ node, messageId: "jsx" })
      },
      ImportExpression(node) {
        if (browserBody(node) !== undefined) context.report({ node, messageId: "dynamicImport" })
      }
    }
  }
})
