import { classifyDatastarAttributeName } from "./attribute-names.js"
import {
  isDatastarAttribute,
  isExpressionForm,
  modifierTargetOf,
  takesSignalFilter,
  takesSignalName,
  type ResolvedDatastarAttribute
} from "./attribute-metadata.js"
import { isExpr, toJs } from "./expression.js"
import { renderDatastarModifierSuffixes } from "./modifier-rendering.js"
import { isDatastarModifiedValue } from "./modifiers.js"
import { noSignalUse, type SignalUse } from "./page-signals.js"
import { resolveSignalFilter, type SignalFilter } from "./signal-filter.js"
import { signalRootsOf } from "./signal-roots.js"
import { Signal } from "./signals.js"
import { initialSignals } from "./state.js"

/** A JSX attribute after Datastar-specific name and value normalization. */
type NormalizedDatastarAttribute = {
  /** Rendered attribute name, including modifier suffixes when present. */
  readonly name: string
  /** Value ready for the generic JSX primitive-value check. */
  readonly value: unknown
  /** The signals the attribute reads, and the ones it puts on the page. */
  readonly use: SignalUse
}

/**
 * Error thrown while building an element whose Datastar attribute Datastar would ignore or
 * misread: a name in old syntax, a key that creates an untyped signal, or a plain string where
 * Datastar runs code. The message names the fix.
 */
export class DatastarAttributeError extends Error {
  constructor(
    readonly attribute: string,
    message: string
  ) {
    super(`${attribute}: ${message}`)
  }
}

const typedFix = (resolved: ResolvedDatastarAttribute): string => {
  if (takesSignalName(resolved)) return "Pass a state ref, such as {form.refs.email}."
  if (takesSignalFilter(resolved))
    return "Pass true, a state, or a filter such as { include: [form] }."
  return "Pass a state ref, a client(...) function, or a command. Only source nothing typed can express belongs in unsafeExpression(...)."
}

// Strings are code or signal names wherever Datastar evaluates the value; elsewhere, such as
// data-preserve-attr or data-ignore, they are plain text.
const takesCode = (resolved: ResolvedDatastarAttribute): boolean =>
  isExpressionForm(resolved) || takesSignalName(resolved) || takesSignalFilter(resolved)

const isSignalFilter = (value: unknown): value is SignalFilter =>
  typeof value === "object" && value !== null && !isExpr(value) && !Array.isArray(value)

// Objects (expressions, arrays, plain objects) always serialize; primitives only where the
// attribute takes expression source. Custom `data-*` attributes resolve to undefined.
const normalizeDatastarValue = (
  name: string,
  resolved: ResolvedDatastarAttribute | undefined,
  authored: unknown
): unknown => {
  if (resolved !== undefined && typeof authored === "string" && takesCode(resolved)) {
    throw new DatastarAttributeError(
      name,
      `Datastar would run this string as unchecked code. ${typedFix(resolved)}`
    )
  }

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

// data-signals takes states only: any other value creates signals no typed ref points at. A state
// sets its initial values only where the browser has none, so a re-rendered element never
// overwrites what the user typed. `unsafeExpression(...)` stays the escape hatch.
const signalsAttribute = (
  resolved: ResolvedDatastarAttribute | undefined,
  value: unknown
): NormalizedDatastarAttribute => {
  const initial = initialSignals(value)
  if (initial !== undefined) {
    return {
      name: "data-signals__ifmissing",
      value: normalizeDatastarValue("data-signals", resolved, initial),
      use: { reads: [], places: Object.keys(initial), opaque: false }
    }
  }
  if (isExpr(value)) {
    return {
      name: "data-signals",
      value: normalizeDatastarValue("data-signals", resolved, value),
      use: { reads: [], places: [], opaque: true }
    }
  }
  throw new DatastarAttributeError(
    "data-signals",
    'it takes a state or a list of states, which give every signal a typed ref. Declare the values in a state, such as state("ui", { open: false }), and write data-signals={ui}. A state already sets values only where the browser has none, so it takes no modifiers.'
  )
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
 * @throws {@link DatastarAttributeError} When Datastar would ignore or misread the name, or a
 *   string stands where Datastar runs code.
 * @throws {TypeError} When a modifier wrapper targets an unsupported attribute or modifier.
 */
export const normalizeDatastarAttribute = (
  name: string,
  value: unknown
): NormalizedDatastarAttribute => {
  if (!isDatastarAttribute(name)) {
    return { name, value, use: noSignalUse }
  }

  const named = classifyDatastarAttributeName(name)
  if (named._tag === "invalid") throw new DatastarAttributeError(name, named.problem)
  const resolved = named._tag === "datastar" ? named.resolved : undefined

  if (name === "data-signals") return signalsAttribute(resolved, value)

  // `data-ref` sets its signal; every other attribute reads the signals its value names.
  const use: SignalUse =
    name === "data-ref" && value instanceof Signal
      ? { reads: [], places: [value.name], opaque: false }
      : { reads: signalRootsOf(value), places: [], opaque: false }

  if (isDatastarModifiedValue(value)) {
    const target = resolved === undefined ? undefined : modifierTargetOf(resolved)
    if (target === undefined) {
      throw new TypeError(`Datastar attribute ${JSON.stringify(name)} does not accept modifiers`)
    }

    const suffixes = renderDatastarModifierSuffixes(target, name, value.modifiers)
    return {
      name: suffixes.length === 0 ? name : `${name}__${suffixes.join("__")}`,
      value: normalizeDatastarValue(name, resolved, value.value),
      use
    }
  }

  return { name, value: normalizeDatastarValue(name, resolved, value), use }
}
