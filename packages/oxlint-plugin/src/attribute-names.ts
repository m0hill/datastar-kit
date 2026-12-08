import { defineRule, type ESTree } from "@oxlint/plugins"
import { datastarAttributeNames, inspectAttributeName } from "datastar-kit/lint"

// WAI-ARIA 1.3 states and properties.
const ariaAttributeNames = [
  "aria-activedescendant",
  "aria-atomic",
  "aria-autocomplete",
  "aria-braillelabel",
  "aria-brailleroledescription",
  "aria-busy",
  "aria-checked",
  "aria-colcount",
  "aria-colindex",
  "aria-colindextext",
  "aria-colspan",
  "aria-controls",
  "aria-current",
  "aria-describedby",
  "aria-description",
  "aria-details",
  "aria-disabled",
  "aria-errormessage",
  "aria-expanded",
  "aria-flowto",
  "aria-haspopup",
  "aria-hidden",
  "aria-invalid",
  "aria-keyshortcuts",
  "aria-label",
  "aria-labelledby",
  "aria-level",
  "aria-live",
  "aria-modal",
  "aria-multiline",
  "aria-multiselectable",
  "aria-orientation",
  "aria-owns",
  "aria-placeholder",
  "aria-posinset",
  "aria-pressed",
  "aria-readonly",
  "aria-relevant",
  "aria-required",
  "aria-roledescription",
  "aria-rowcount",
  "aria-rowindex",
  "aria-rowindextext",
  "aria-rowspan",
  "aria-selected",
  "aria-setsize",
  "aria-sort",
  "aria-valuemax",
  "aria-valuemin",
  "aria-valuenow",
  "aria-valuetext"
]
const ariaAttributes = new Set(ariaAttributeNames)

const damerauLevenshteinDistance = (left: string, right: string): number => {
  const distances = Array.from({ length: left.length + 1 }, (_, row) =>
    Array.from({ length: right.length + 1 }, (_, column) =>
      row === 0 ? column : column === 0 ? row : 0
    )
  )
  const at = (row: number, column: number): number => distances[row]?.[column] ?? 0
  for (let row = 1; row <= left.length; row += 1) {
    for (let column = 1; column <= right.length; column += 1) {
      let distance = Math.min(
        at(row - 1, column) + 1,
        at(row, column - 1) + 1,
        at(row - 1, column - 1) + (left[row - 1] === right[column - 1] ? 0 : 1)
      )
      if (
        row > 1 &&
        column > 1 &&
        left[row - 1] === right[column - 2] &&
        left[row - 2] === right[column - 1]
      ) {
        distance = Math.min(distance, at(row - 2, column - 2) + 1)
      }
      const values = distances[row]
      if (values !== undefined) values[column] = distance
    }
  }
  return at(left.length, right.length)
}

// The candidate within one edit of `name`: the likely intended spelling of a typo.
const closestName = (name: string, candidates: readonly string[]): string | undefined =>
  candidates.find((candidate) => damerauLevenshteinDistance(name, candidate) <= 1)

const attributeName = (name: ESTree.JSXAttributeName): string =>
  name.type === "JSXIdentifier" ? name.name : `${name.namespace.name}:${name.name.name}`

const propertyName = (
  property: ESTree.ObjectExpression["properties"][number]
): string | undefined => {
  if (property.type !== "Property" || property.computed) return undefined
  if (property.key.type === "Identifier") return property.key.name
  return property.key.type === "Literal" ? String(property.key.value) : undefined
}

/**
 * Reports attribute names that render but do nothing in the browser: a misspelled Datastar or ARIA
 * attribute, and a Datastar name Datastar would ignore or misread.
 */
export const attributeNamesRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow misspelled Datastar and ARIA attributes, and Datastar names Datastar would ignore or misread."
    },
    messages: {
      unknownAria: 'Unknown ARIA attribute "{{name}}".',
      unknownAriaSuggestion: 'Unknown ARIA attribute "{{name}}". Did you mean "{{suggestion}}"?',
      unknownDatastar: 'Unknown Datastar attribute "{{name}}". Did you mean "{{suggestion}}"?',
      invalidDatastar: "{{name}}: {{problem}}"
    }
  },
  createOnce(context) {
    const check = (name: string, node: ESTree.Node): void => {
      if (name.startsWith("aria-")) {
        if (ariaAttributes.has(name)) return
        const suggestion = closestName(name, ariaAttributeNames)
        context.report(
          suggestion === undefined
            ? { node, messageId: "unknownAria", data: { name } }
            : { node, messageId: "unknownAriaSuggestion", data: { name, suggestion } }
        )
        return
      }
      if (!name.startsWith("data-")) return
      const kind = inspectAttributeName(name)
      if (kind._tag === "invalid") {
        context.report({
          node,
          messageId: "invalidDatastar",
          data: { name, problem: kind.problem }
        })
      } else if (kind._tag === "custom") {
        const suggestion = closestName(kind.baseName, datastarAttributeNames)
        if (suggestion !== undefined) {
          context.report({
            node,
            messageId: "unknownDatastar",
            data: { name: kind.baseName, suggestion }
          })
        }
      }
    }

    return {
      JSXOpeningElement(node) {
        // Components take props, not attributes; HTML and custom elements are lowercase.
        if (node.name.type !== "JSXIdentifier" || !/^[a-z]/.test(node.name.name)) return
        for (const attribute of node.attributes) {
          if (attribute.type === "JSXAttribute") {
            check(attributeName(attribute.name), attribute.name)
          } else if (attribute.argument.type === "ObjectExpression") {
            for (const property of attribute.argument.properties) {
              const name = propertyName(property)
              if (name !== undefined && property.type === "Property") check(name, property.key)
            }
          }
        }
      }
    }
  }
})
