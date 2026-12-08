import { ExprBase } from "./expression.js"
import { isDatastarModifiedValue } from "./modifiers.js"
import { isState } from "./state.js"

/**
 * The signals a value reads, each as a path such as `form.email` or a top-level name such as
 * `form`: from expressions, states, and the maps, lists, filters, and modifiers that hold them.
 */
export const signalReadsOf = (value: unknown): readonly string[] => {
  if (isDatastarModifiedValue(value)) return signalReadsOf(value.value)
  if (value instanceof ExprBase) return value.signalReads()
  if (isState(value)) return [value.name]
  if (Array.isArray(value)) return value.flatMap(signalReadsOf)
  if (value instanceof Object && !(value instanceof RegExp)) {
    return Object.values(value).flatMap(signalReadsOf)
  }
  return []
}
