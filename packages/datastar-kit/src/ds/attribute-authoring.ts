import { assertHtmlAttributeName } from "../html.js"
import { classifyDatastarAttributeName } from "./attribute-names.js"
import {
  datastarAttributeDefinitions,
  isDatastarAttribute,
  isExpressionForm,
  modifierTargetOf,
  runsAsOf,
  takesSignalFilter,
  takesSignalName,
  type ResolvedDatastarAttribute
} from "./attribute-metadata.js"
import { ClientExpr } from "./client.js"
import { isExpr, toJs } from "./expression.js"
import { renderDatastarModifierSuffixes } from "./modifier-rendering.js"
import { isDatastarModifiedValue } from "./modifiers.js"
import { noSignalUse, type SignalUse } from "./page-signals.js"
import { resolveSignalFilter, type SignalFilter } from "./signal-filter.js"
import { signalReadsOf } from "./signal-reads.js"
import { Signal } from "./signals.js"
import { initialSignals } from "./state.js"
import { isBoolean, isNumber, isObject, isText } from "../values.js"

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

// The attributes mod(...) works on, for the message when it is used on another.
const modifierAttributes = `Modifiers work on ${datastarAttributeDefinitions
  .flatMap((definition) => [
    ...("exactModifierTarget" in definition ? [definition.name] : []),
    ...("keyedModifierTarget" in definition ? [`${definition.name}:<key>`] : [])
  ])
  .join(", ")}.`

const typedFix = (resolved: ResolvedDatastarAttribute): string => {
  if (takesSignalName(resolved)) return "Pass a state ref, such as {form.refs.email}."
  if (takesSignalFilter(resolved))
    return "Pass true, a state, or a filter such as { include: [form] }."
  return "Pass a state ref, a client(...) function, or a fetch action such as post(url). Only source nothing typed can express belongs in unsafeExpression(...)."
}

// Strings are code or signal names wherever Datastar evaluates the value; elsewhere, such as
// data-preserve-attr or data-ignore, they are plain text.
const takesCode = (resolved: ResolvedDatastarAttribute): boolean =>
  isExpressionForm(resolved) || takesSignalName(resolved) || takesSignalFilter(resolved)

const isSignalFilter = (value: unknown): value is SignalFilter =>
  isObject(value) && !isExpr(value) && !Array.isArray(value)

const normalizeDatastarValue = (
  name: string,
  resolved: ResolvedDatastarAttribute | undefined,
  authored: unknown
): unknown => {
  if (name === "data-preserve-attr" && isText(authored)) {
    for (const part of authored.split(" ")) {
      if (part) assertHtmlAttributeName(part)
    }
    return authored
  }
  if (resolved !== undefined && isText(authored) && takesCode(resolved)) {
    throw new DatastarAttributeError(
      name,
      `Datastar would run this string as unchecked code. ${typedFix(resolved)}`
    )
  }

  if (authored instanceof Signal && resolved !== undefined && takesSignalName(resolved)) {
    return authored.name
  }

  if (authored instanceof ClientExpr && resolved !== undefined) {
    return authored.renderOn(runsAsOf(resolved))
  }

  const value =
    resolved !== undefined && takesSignalFilter(resolved) && isSignalFilter(authored)
      ? resolveSignalFilter(authored, "attribute")
      : authored
  const serializable =
    isObject(value) ||
    (resolved !== undefined &&
      isExpressionForm(resolved) &&
      (isNumber(value) || isBoolean(value) || value === null))

  return serializable ? toJs(value) : value
}

const signalsAttribute = (
  resolved: ResolvedDatastarAttribute | undefined,
  value: unknown
): NormalizedDatastarAttribute => {
  const initial = initialSignals(value)
  if (initial !== undefined) {
    return {
      name: "data-signals__ifmissing",
      value: normalizeDatastarValue("data-signals", resolved, initial),
      use: { reads: [], places: Object.entries(initial) }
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

  const use: SignalUse =
    name === "data-ref" && value instanceof Signal
      ? { reads: [], places: [[value.name, undefined]] }
      : { reads: signalReadsOf(value), places: [] }

  if (isDatastarModifiedValue(value)) {
    const target = resolved === undefined ? undefined : modifierTargetOf(resolved)
    if (target === undefined) {
      throw new DatastarAttributeError(
        name,
        `it does not accept modifiers, so pass the value without mod(...). ${modifierAttributes}`
      )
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
