import {
  isDatastarAttribute,
  isExpressionForm,
  modifierTargetOf,
  resolveDatastarAttribute,
  takesSignalFilter,
  takesSignalName,
  type ResolvedDatastarAttribute
} from "./attribute-metadata.js"
import type { SignalFilter } from "./attribute-types.js"
import { isExpr, toJs } from "./expression.js"
import { renderDatastarModifierSuffixes } from "./modifier-rendering.js"
import { isDatastarModifiedValue, mod } from "./modifiers.js"
import { resolveSignalFilter } from "./signal-filter.js"
import { Signal } from "./signals.js"
import { initialSignals } from "./state.js"

/** A JSX attribute after Datastar-specific name and value normalization. */
export type NormalizedDatastarAttribute = {
  /** Rendered attribute name, including modifier suffixes when present. */
  readonly name: string
  /** Value ready for the generic JSX primitive-value check. */
  readonly value: unknown
}

// Filter attributes also take booleans, strings, and expressions; only a plain object is a filter.
const isSignalFilter = (value: unknown): value is SignalFilter =>
  typeof value === "object" && value !== null && !isExpr(value) && !Array.isArray(value)

// Objects (expressions, arrays, plain objects) always serialize; primitives only where the
// attribute takes expression source. Custom `data-*` attributes resolve to undefined.
const normalizeDatastarValue = (
  resolved: ResolvedDatastarAttribute | undefined,
  authored: unknown
): unknown => {
  if (authored instanceof Signal && resolved !== undefined && takesSignalName(resolved)) {
    return authored.name
  }

  const value =
    resolved !== undefined && takesSignalFilter(resolved) && isSignalFilter(authored)
      ? resolveSignalFilter(authored)
      : authored
  const serializable =
    (typeof value === "object" && value !== null) ||
    (resolved !== undefined &&
      isExpressionForm(resolved) &&
      (typeof value === "number" || typeof value === "boolean" || value === null))

  return serializable ? toJs(value) : value
}

/**
 * Normalizes one authored JSX attribute using Datastar serialization and modifier policy.
 *
 * Non-`data-*` attributes pass through unchanged. Canonical and custom `data-*` attributes share
 * structured expression serialization, while canonical metadata controls signal-name values,
 * primitive expression values, and modifier compatibility.
 *
 * @param name - Normalized HTML attribute name supplied by the JSX runtime.
 * @param value - Authored JSX attribute value.
 * @returns The rendered attribute name and its normalized value.
 * @throws {TypeError} When a modifier wrapper targets an unsupported attribute or modifier.
 */
export const normalizeDatastarAttribute = (
  name: string,
  value: unknown
): NormalizedDatastarAttribute => {
  if (!isDatastarAttribute(name)) {
    return { name, value }
  }

  // A state sets its initial values only where the browser has none, so a re-rendered element
  // never overwrites what the user typed.
  const initial = name === "data-signals" ? initialSignals(value) : undefined
  if (initial !== undefined) {
    return normalizeDatastarAttribute(name, mod(initial, { ifMissing: true }))
  }

  const resolved = resolveDatastarAttribute(name)

  if (isDatastarModifiedValue(value)) {
    const target = resolved === undefined ? undefined : modifierTargetOf(resolved)
    if (target === undefined) {
      throw new TypeError(`Datastar attribute ${JSON.stringify(name)} does not accept modifiers`)
    }

    const suffixes = renderDatastarModifierSuffixes(target, name, value.modifiers)
    return {
      name: suffixes.length === 0 ? name : `${name}__${suffixes.join("__")}`,
      value: normalizeDatastarValue(resolved, value.value)
    }
  }

  return { name, value: normalizeDatastarValue(resolved, value) }
}
