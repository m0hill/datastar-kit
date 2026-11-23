import type { SignalFilter, SignalFilterPaths } from "./attribute-types.js"
import { regex } from "./expression.js"
import { Signal } from "./signals.js"
import { isState } from "./state.js"

/** A signal ref or a `state(...)`: something a signal filter can select by its path. */
export type SignalPath = { readonly name: string }

const isSignalPath = (value: unknown): value is SignalPath =>
  value instanceof Signal || isState(value)

const isSignalPathList = (value: unknown): value is readonly SignalPath[] =>
  Array.isArray(value) && value.every(isSignalPath)

// Signal names hold only letters, digits, underscores, and dots, so the dot is all that needs
// escaping. The pattern also matches every path below each name, which covers a whole state.
const pathsPattern = (paths: readonly SignalPath[]) =>
  regex(`^(?:${paths.map((path) => path.name.replaceAll(".", "\\.")).join("|")})(?:\\.|$)`)

const resolvePaths = (paths: SignalFilterPaths | undefined) => {
  if (isSignalPath(paths)) return pathsPattern([paths])
  return isSignalPathList(paths) ? pathsPattern(paths) : paths
}

/**
 * Replaces the signal refs and states in a signal filter's `include` and `exclude` with the
 * regular expression that matches their paths.
 */
export const resolveSignalFilter = (filter: SignalFilter) =>
  Object.fromEntries(Object.entries(filter).map(([key, paths]) => [key, resolvePaths(paths)]))
