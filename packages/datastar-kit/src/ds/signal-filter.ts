import type { Expr } from "./expression.js"
import { Signal } from "./signals.js"
import { isState, type AnyState } from "./state.js"

/** A signal ref or `state(...)`: something a signal filter selects by its path. */
export type SignalPath = (Expr & { readonly name: string }) | AnyState

/**
 * What a signal filter selects. Prefer refs and states, such as `[form.refs.email, dialog]`:
 * each selects its own path and every path below it, and follows the state when it is renamed.
 * An empty list selects nothing.
 */
export type SignalFilterPaths = SignalPath | readonly SignalPath[] | RegExp

/**
 * Datastar signal filter used by fetch actions and filter-valued
 * attributes such as `data-json-signals`.
 */
// A type alias rather than an interface, so it fits JSX attribute value index signatures.
export type SignalFilter = {
  /** Signals to include: signal refs or states, or a regular expression over signal paths. */
  readonly include?: SignalFilterPaths | undefined
  /** Signals to exclude: signal refs or states, or a regular expression over signal paths. */
  readonly exclude?: SignalFilterPaths | undefined
}

const isSignalPath = (value: unknown): value is SignalPath =>
  value instanceof Signal || isState(value)

const isSignalPathList = (value: unknown): value is readonly SignalPath[] =>
  Array.isArray(value) && value.every(isSignalPath)

/**
 * Source of the regular expression that matches these paths and every path below them. An empty
 * list matches no path, so `include: []` sends no signals.
 */
export const pathsSource = (paths: readonly SignalPath[]): string =>
  `^(?:${paths.map((path) => path.name.replaceAll(".", "\\.")).join("|")})(?:\\.|$)`

// Datastar replaces its default exclude pattern when given one. Excluding a field by ref
// must not also put local state and validation messages in the request.
const localPath = /(^|\.)_/

const resolvePaths = (paths: SignalFilterPaths | undefined, keepLocal: boolean) => {
  const list = isSignalPath(paths) ? [paths] : paths
  if (!isSignalPathList(list)) return list
  const source = pathsSource(list)
  return new RegExp(keepLocal ? `${localPath.source}|${source}` : source)
}

/** Attribute filters can observe local fields. Request filters omit them by default. */
export const resolveSignalFilter = (filter: SignalFilter, target: "attribute" | "request") =>
  Object.fromEntries(
    Object.entries(filter).map(([key, paths]) => [
      key,
      resolvePaths(paths, target === "request" && key === "exclude")
    ])
  )
