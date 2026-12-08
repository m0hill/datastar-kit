import { defineRule, type ESTree } from "@oxlint/plugins"
import { htmlNestingProblem, movesTextOut } from "./html-parser.ts"

type Node = ESTree.Node

const intrinsicTag = (name: ESTree.JSXElementName): string | undefined =>
  name.type === "JSXIdentifier" && /^[a-z]/.test(name.name) ? name.name : undefined

const isCallbackArgument = (node: Node): boolean =>
  node.parent?.type === "CallExpression" &&
  node.parent.arguments.some((argument) => argument === node)

const isFunction = (node: Node): boolean =>
  node.type === "ArrowFunctionExpression" ||
  node.type === "FunctionExpression" ||
  node.type === "FunctionDeclaration"

// The HTML elements a node renders inside, nearest first. Fragments, expressions, and callbacks
// such as `.map(...)` are see-through; a component, an attribute, or any other function ends the
// list, since what renders around it is unknown here.
const openAncestors = (node: Node): readonly string[] => {
  const tags: string[] = []
  for (let current = node.parent; current != null; current = current.parent) {
    if (current.type === "JSXAttribute") break
    if (isFunction(current) && !isCallbackArgument(current)) break
    if (current.type === "JSXElement") {
      const tag = intrinsicTag(current.openingElement.name)
      if (tag === undefined) break
      tags.push(tag)
    }
  }
  return tags
}

/**
 * Reports JSX nesting the HTML parser rewrites, such as a `<div>` inside a `<p>`. The server
 * renders the markup as written, the browser builds a different DOM, and Datastar's morphs and
 * selectors then work on elements that are not where the code put them.
 */
export const htmlNestingRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow JSX nesting the HTML parser rewrites, so the browser's DOM matches the markup."
    },
    messages: {
      nesting: "{{problem}}",
      text: "Text inside <{{parent}}>: the HTML parser moves it out of the <{{parent}}>, so the browser's DOM will not match this markup"
    }
  },
  createOnce(context) {
    return {
      JSXElement(node) {
        const tag = intrinsicTag(node.openingElement.name)
        if (tag === undefined) return
        const problem = htmlNestingProblem(tag, openAncestors(node))
        if (problem !== undefined) {
          context.report({
            node: node.openingElement.name,
            messageId: "nesting",
            data: { problem }
          })
        }
      },
      JSXText(node) {
        if (node.value.trim() === "") return
        const parent = openAncestors(node)[0]
        if (parent !== undefined && movesTextOut(parent)) {
          context.report({ node, messageId: "text", data: { parent } })
        }
      }
    }
  }
})
