// Checks authored Datastar attribute names for the JSX checker. The rules are the core's own, so a
// name passes here exactly when it renders.
import {
  datastarAttributeDefinitions,
  datastarAttributeRoot
} from "../../packages/datastar-kit/src/ds/attribute-metadata.js"
import { classifyDatastarAttributeName } from "../../packages/datastar-kit/src/ds/attribute-names.js"

type DatastarAttributeNameInspection =
  | {
      readonly _tag: "custom"
      /** Custom attribute name without a key. */
      readonly baseName: string
      /** Nearby canonical name when the custom name is likely a typo. */
      readonly suggestion: string | undefined
    }
  | {
      readonly _tag: "known"
      /** Canonical attribute name without a key. */
      readonly name: string
    }
  | {
      /** Datastar would ignore or misread the name; the message names the fix. */
      readonly _tag: "invalid"
      readonly message: string
    }

const damerauLevenshteinDistance = (left: string, right: string): number => {
  const rows = left.length + 1
  const columns = right.length + 1
  const distances = Array.from({ length: rows }, () => Array<number>(columns).fill(0))
  const distanceAt = (row: number, column: number): number => distances[row]?.[column] ?? 0

  for (let row = 0; row < rows; row += 1) {
    const values = distances[row]
    if (values !== undefined) values[0] = row
  }
  const firstRow = distances[0]
  if (firstRow !== undefined) {
    for (let column = 0; column < columns; column += 1) firstRow[column] = column
  }

  for (let row = 1; row < rows; row += 1) {
    const values = distances[row]
    if (values === undefined) continue

    for (let column = 1; column < columns; column += 1) {
      const substitutionCost = left[row - 1] === right[column - 1] ? 0 : 1
      const deletion = distanceAt(row - 1, column) + 1
      const insertion = distanceAt(row, column - 1) + 1
      const substitution = distanceAt(row - 1, column - 1) + substitutionCost
      let distance = Math.min(deletion, insertion, substitution)

      if (
        row > 1 &&
        column > 1 &&
        left[row - 1] === right[column - 2] &&
        left[row - 2] === right[column - 1]
      ) {
        distance = Math.min(distance, distanceAt(row - 2, column - 2) + 1)
      }

      values[column] = distance
    }
  }

  return distanceAt(left.length, right.length)
}

/** Returns the candidate within one edit of `name`, the likely intended spelling of a typo. */
export const closestName = (name: string, candidates: readonly string[]): string | undefined => {
  let closest: string | undefined
  let closestDistance = Number.POSITIVE_INFINITY

  for (const candidate of candidates) {
    const distance = damerauLevenshteinDistance(name, candidate)
    if (distance < closestDistance) {
      closest = candidate
      closestDistance = distance
    }
  }

  return closestDistance <= 1 ? closest : undefined
}

const datastarAttributeNames = datastarAttributeDefinitions.map((definition) => definition.name)

/**
 * Inspects an authored attribute name with the core's rules. Unknown names are custom, because
 * primitive custom `data-*` attributes are valid authoring extensions.
 */
export const inspectDatastarAttributeName = (name: string): DatastarAttributeNameInspection => {
  const named = classifyDatastarAttributeName(name)
  if (named._tag === "invalid") return { _tag: "invalid", message: named.problem }
  if (named._tag === "datastar") return { _tag: "known", name: named.resolved.definition.name }
  const [baseName = name] = datastarAttributeRoot(name).split(":", 1)
  return { _tag: "custom", baseName, suggestion: closestName(baseName, datastarAttributeNames) }
}
