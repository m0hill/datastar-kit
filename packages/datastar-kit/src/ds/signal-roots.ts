import { ExprBase } from "./expression.js"
import { isDatastarModifiedValue } from "./modifiers.js"
import { isState } from "./state.js"

/**
 * The top-level signals a value reads, such as `form` for `form.refs.email`: from expressions,
 * states, and the maps, lists, filters, and modifiers that hold them.
 */
export const signalRootsOf = (value: unknown): readonly string[] => {
  if (isDatastarModifiedValue(value)) return signalRootsOf(value.value)
  if (value instanceof ExprBase) return value.signalRoots()
  if (isState(value)) return [value.name]
  if (Array.isArray(value)) return value.flatMap(signalRootsOf)
  if (value instanceof Object && !(value instanceof RegExp)) {
    return Object.values(value).flatMap(signalRootsOf)
  }
  return []
}
