import { regex, type Expr } from "./expression.js"
import { Signal } from "./signals.js"
import { isState, type AnyState } from "./state.js"

/** A signal ref, computed ref, or `state(...)`: something a signal filter selects by its path. */
export type SignalPath = (Expr & { readonly name: string }) | AnyState

/**
 * What a signal filter selects. Prefer refs and states, such as `[form.refs.email, dialog]`:
 * each selects its own path and every path below it, and follows the state when it is renamed.
 */
export type SignalFilterPaths = SignalPath | readonly SignalPath[] | Expr<RegExp> | RegExp | string

/**
 * Datastar signal filter used by fetch actions, `@setAll()`, `@toggleAll()`, and filter-valued
 * attributes such as `data-json-signals`.
 */
// A type alias rather than an interface, so it fits JSX attribute value index signatures.
export type SignalFilter = {
  /** Signals to include: signal refs or states, or a regular expression over signal paths. */
  readonly include?: SignalFilterPaths | undefined
  /** Signals to exclude: signal refs or states, or a regular expression over signal paths. */
  readonly exclude?: SignalFilterPaths | undefined
}

// Computed refs are Signals at runtime, so these two cases cover every SignalPath.
const isSignalPath = (value: unknown): value is SignalPath =>
  value instanceof Signal || isState(value)

const isSignalPathList = (value: unknown): value is readonly SignalPath[] =>
  Array.isArray(value) && value.every(isSignalPath)

// Signal names hold only letters, digits, underscores, and dots, so the dot is all that needs
// escaping.
/** Source of the regular expression that matches these paths and every path below them. */
export const pathsSource = (paths: readonly SignalPath[]): string =>
  `^(?:${paths.map((path) => path.name.replaceAll(".", "\\.")).join("|")})(?:\\.|$)`

const pathsPattern = (paths: readonly SignalPath[]) => regex(pathsSource(paths))

const resolvePaths = (paths: SignalFilterPaths | undefined) => {
  if (isSignalPath(paths)) return pathsPattern([paths])
  return isSignalPathList(paths) ? pathsPattern(paths) : paths
}

/**
 * Replaces the signal refs and states in a signal filter's `include` and `exclude` with the
 * regular expression that matches their paths and every path below them.
 */
export const resolveSignalFilter = (filter: SignalFilter) =>
  Object.fromEntries(Object.entries(filter).map(([key, paths]) => [key, resolvePaths(paths)]))
