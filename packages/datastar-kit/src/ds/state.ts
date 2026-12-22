import type { StandardSchemaV1 } from "../standard-schema.js"
import type { SignalState, SignalValue } from "../types.js"
import { assertTopLevelSignalName, Signal } from "./signals.js"
import { isObject, isText } from "../values.js"

type IsUnion<T, Candidate = T> = [T] extends [never]
  ? false
  : T extends unknown
    ? [Candidate] extends [T]
      ? false
      : true
    : false

type WidenPrimitive<Value extends SignalValue, Primitive extends SignalValue> = [
  Primitive
] extends [Value]
  ? Primitive
  : IsUnion<Value> extends true
    ? Value
    : Primitive

type WidenSignalValue<Value extends SignalValue> = [Value] extends [string]
  ? WidenPrimitive<Value, string>
  : [Value] extends [number]
    ? WidenPrimitive<Value, number>
    : [Value] extends [boolean]
      ? WidenPrimitive<Value, boolean>
      : [Value] extends [null]
        ? null
        : [Value] extends [readonly (infer Item extends SignalValue)[]]
          ? readonly WidenSignalValue<Item>[]
          : [Value] extends [SignalState]
            ? WidenSignalObject<Value>
            : Value

type WidenSignalObject<T extends SignalState> = {
  readonly [Key in keyof T & string]: WidenSignalValue<T[Key]>
}

type SignalRefFor<Value extends SignalValue, Name extends string> = [Value] extends [
  readonly SignalValue[]
]
  ? Signal<Value, Name>
  : [Value] extends [SignalState]
    ? StateSignalRefs<Value, Name>
    : Signal<Value, Name>

// A patch holds a field's own type: `null` only where the field declares it. Datastar removes a
// signal patched to `null`, and a removed field would no longer hold what its ref is typed as.
type StatePatchValue<Value extends SignalValue> = [Value] extends [readonly SignalValue[]]
  ? Value
  : [Value] extends [SignalState]
    ? StatePatch<Value>
    : Value

/** Nested typed Datastar signal references for a `state(...)` object. */
export type StateSignalRefs<T extends SignalState, Prefix extends string = ""> = {
  readonly [Key in keyof T & string]: SignalRefFor<
    T[Key],
    Prefix extends "" ? Key : `${Prefix}.${Key}`
  >
}

/** Type-checked partial signal patch accepted by a `state(...)` helper. */
export type StatePatch<T extends SignalState> = {
  readonly [Key in keyof T & string]?: StatePatchValue<T[Key]>
}

declare const undeclaredField: unique symbol
type UndeclaredStateField<Key> = { readonly [undeclaredField]: Key }

// A variable or spread skips TypeScript's excess property check. All of its fields would
// reach the browser, even when just one field matched the state.
type DeclaredFields<T, Values> = SignalValue extends T
  ? Values
  : T extends readonly (infer Item)[]
    ? { [Index in keyof Values]: DeclaredFields<Item, Values[Index]> }
    : T extends SignalState
      ? {
          [Key in keyof Values]: Key extends keyof T
            ? DeclaredFields<T[Key], Values[Key]>
            : UndeclaredStateField<Key>
        }
      : Values

// A generic caller forwarding StatePatch<T> already has the declared keys. Avoid asking
// TypeScript to prove the same thing through a recursive type with T still unresolved.
type PatchInput<T extends SignalState, Values> = Values &
  (StatePatch<T> extends Values ? Values : DeclaredFields<T, Values>)

const stateDefaults: unique symbol = Symbol("datastar-kit.state-defaults")

// Datastar leaves signals whose name starts with "_" out of requests: they stay in the browser.
type BrowserOnly = `_${string}`
const isBrowserOnly = (name: string): boolean => name.startsWith("_")

// Browser-only, so the messages are never sent back.
export const errorsKey = "_errors"
/** The key a state's validation messages live under, beside its fields. */
export type ErrorsKey = typeof errorsKey
export const formErrorKey = "_form"

/** Fields of a state that the browser sends, and so the fields a validator reports on. */
export type SentKey<T extends SignalState> = Exclude<keyof T & string, BrowserOnly>

/**
 * Refs to a state's validation messages: one per field the browser sends, plus `_form` for
 * messages about the whole state. Each holds `""` when there is no message.
 */
export type StateErrorRefs<T extends SignalState, Name extends string = string> = {
  readonly [Key in SentKey<T> | typeof formErrorKey]: Signal<
    string,
    `${Name}.${typeof errorsKey}.${Key}`
  >
}

/** Whether a state's name keeps the whole state in the browser. */
export type IsBrowserOnly<Name extends string> = Name extends BrowserOnly ? true : false

// What `errors` and `invalid` show on a browser-only state, so the type error says why.
type NoMessages<Name extends string> =
  `The state ${Name} starts with an underscore, so the server never reads it and it has no validation messages.`

/** A named, typed signal-state helper created by `state(...)`. */
export interface State<T extends SignalState, Name extends string = string> {
  /** Top-level signal that holds this state. */
  readonly name: Name
  /** @internal Initial signal values, which `data-signals={state}` renders. */
  readonly [stateDefaults]: T
  /** Nested typed leaf signal refs, such as `$name.field`. */
  readonly refs: StateSignalRefs<T, Name>
  /**
   * Returns a type-checked signal patch, under the state's name, for `event.signals(...)` or
   * `reply.signals(...)`.
   */
  patch<Values extends StatePatch<T>>(values: PatchInput<T, Values>): SignalState
  /**
   * Returns the state's starting values, under the state's name, optionally deep-merged with
   * overrides. It also clears validation messages. A state made with `from(values)` starts from
   * those values, so it resets to them.
   */
  reset<Values extends StatePatch<T>>(overrides?: PatchInput<T, Values>): SignalState
  /**
   * Returns this state with other starting values, for `data-signals` on a page whose first
   * render depends on backend data: `data-signals={profile.from({ name: user.name })}`. Like any
   * starting value, they apply only where the browser has none, so they cannot change a value the
   * page already holds; send `reply.signals(profile.patch(values))` for that.
   */
  from<Values extends StatePatch<T>>(values: PatchInput<T, Values>): State<T, Name>
  /**
   * Validation message refs, filled by {@link State.invalid}:
   * `<small data-text={signup.errors.email} />`.
   */
  readonly errors: IsBrowserOnly<Name> extends true
    ? { readonly [Message in NoMessages<Name>]: never }
    : StateErrorRefs<T, Name>
  /**
   * Returns a signal patch that shows these issues in {@link State.errors} and clears every other
   * message. Pass the `issues` of a failed `read.validate`; pass `[]` to clear all messages.
   *
   * Each field shows its first message. An issue about a nested field, such as `address.city`,
   * shows on its top-level field, `errors.address`. An issue about no field shows on `_form`.
   *
   * @example
   * ```ts
   * const result = await read.validate(request, signup, schema)
   * if (result.issues) return reply.signals(signup.invalid(result.issues))
   * ```
   */
  invalid(
    issues: IsBrowserOnly<Name> extends true ? NoMessages<Name> : readonly StandardSchemaV1.Issue[]
  ): SignalState
}

/** Any `state(...)` helper, whatever its fields. `data-signals` and the request readers take it. */
export type AnyState<T extends SignalState = SignalState> = Pick<
  State<T>,
  "name" | typeof stateDefaults
>

export const isState = (value: unknown): value is AnyState =>
  isObject(value) && stateDefaults in value

/**
 * Returns the initial signals of a state, or of a list of states, each under its own name.
 * Returns `undefined` for any other value.
 *
 * @throws {TypeError} When two states in the list share a name, since they would share signals.
 */
export const initialSignals = (value: unknown): SignalState | undefined => {
  const states = isState(value) ? [value] : value
  if (!Array.isArray(states) || !states.every(isState)) return undefined

  const initial: Record<string, SignalValue> = {}
  for (const item of states) {
    if (Object.hasOwn(initial, item.name)) {
      throw new TypeError(
        `data-signals received two states named ${JSON.stringify(item.name)}. States on one page need different names, or they share signals.`
      )
    }
    initial[item.name] = item[stateDefaults]
  }
  return initial
}

const errorKeys = (defaults: SignalState): readonly string[] => [
  ...Object.keys(defaults).filter((key) => !isBrowserOnly(key)),
  formErrorKey
]

const noErrors = (defaults: SignalState): SignalState =>
  Object.fromEntries(errorKeys(defaults).map((key) => [key, ""]))

const errorMessages = (
  defaults: SignalState,
  issues: readonly StandardSchemaV1.Issue[]
): SignalState => {
  const messages = new Map(Object.entries(noErrors(defaults)))
  const seen = new Set<string>()
  for (const issue of issues) {
    const first = issue.path?.[0]
    const segment = isObject(first) ? first.key : first
    const key = isText(segment) && messages.has(segment) ? segment : formErrorKey
    if (seen.has(key)) continue
    seen.add(key)
    messages.set(key, issue.message)
  }
  return Object.fromEntries(messages)
}

export const isSignalObject = (value: SignalValue): value is SignalState =>
  isObject(value) && !Array.isArray(value)

const mergeSignalValue = (base: SignalValue | undefined, override: SignalValue): SignalValue => {
  if (base !== undefined && isSignalObject(base) && isSignalObject(override)) {
    return mergeSignalState(base, override)
  }

  return structuredClone(override)
}

const mergeSignalState = (base: SignalState, overrides: SignalState): SignalState => {
  const merged: Record<string, SignalValue> = structuredClone(base)

  for (const [key, value] of Object.entries(overrides)) {
    merged[key] = mergeSignalValue(base[key], value)
  }

  return merged
}

type SignalRefTree = { readonly [key: string]: Signal<SignalValue> | SignalRefTree }

const buildRefs = (value: SignalState, prefix = ""): SignalRefTree =>
  Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      assertTopLevelSignalName(key)
      const name = prefix.length === 0 ? key : `${prefix}.${key}`
      return [key, isSignalObject(item) ? buildRefs(item, name) : new Signal<SignalValue>(name)]
    })
  )

const buildState = <T extends SignalState, Name extends string>(
  name: Name,
  initial: T
): State<T, Name> => {
  // SAFETY: buildRefs mirrors the defaults tree with a Signal per leaf and a subtree per object.
  const refs = buildRefs(initial, name) as StateSignalRefs<T, Name>
  // A browser-only state never reaches the server, so nothing could fill messages for it.
  const browserOnly = isBrowserOnly(name)
  const clearedErrors: SignalState = browserOnly ? {} : { [errorsKey]: noErrors(initial) }
  const initialWith = (values: StatePatch<T> | undefined): SignalState =>
    values === undefined
      ? structuredClone(initial)
      : // SAFETY: every StatePatch value is a SignalValue; TypeScript cannot prove that for a
        // generic mapped type.
        mergeSignalState(initial, values as SignalState)

  return {
    name,
    [stateDefaults]: { ...initial, ...clearedErrors },
    refs,
    patch(values) {
      // SAFETY: as in initialWith(), StatePatch values are always SignalValues.
      return { [name]: structuredClone(values as SignalState) }
    },
    from(values) {
      // SAFETY: a StatePatch<T> only holds T's keys with T's value types, so merging it keeps T.
      return buildState(name, initialWith(values) as T)
    },
    reset(overrides) {
      return { [name]: { ...initialWith(overrides), ...clearedErrors } }
    },
    // SAFETY: errorKeys lists exactly the sent keys of T plus "_form", each a string leaf. A
    // browser-only state's type has no message keys, so it gets none.
    errors: (browserOnly ? {} : buildRefs(noErrors(initial), `${name}.${errorsKey}`)) as State<
      T,
      Name
    >["errors"],
    // SAFETY: a browser-only state's type takes a message string here, which no caller can
    // pass without a type error, and this throws before reading it; any other state takes issues.
    invalid: ((issues: readonly StandardSchemaV1.Issue[]) => {
      if (browserOnly) {
        throw new TypeError(
          `The state ${name} starts with an underscore, so the server never reads it and it has no validation messages.`
        )
      }
      return { [name]: { [errorsKey]: errorMessages(initial, issues) } }
    }) as State<T, Name>["invalid"]
  }
}

/**
 * Creates a typed helper for one named piece of signal state.
 *
 * Every signal in the state lives under `name`, so `state("signup", { email: "" })` owns
 * `$signup.email` and nothing else. Put a state on the page with `data-signals={state}`, which
 * sets its initial values without overwriting ones the browser already has; when those values
 * come from backend data, use `data-signals={state.from(values)}`. Read it back from a
 * request with `read.validate(request, state, schema)`, show what failed with `invalid`, and
 * change it with `patch` or `reset`. A state holds one validation message per field the browser
 * sends, under `errors`; do not declare an errors field yourself. A browser-only state, whose name
 * starts with `_`, has no messages, since the server never reads it.
 *
 * Names starting with `_` stay in the browser: the server can send them, but never receives them.
 * Use that for UI state the server does not need, either for one field, as in
 * `state("search", { query: "", _open: false })`, or for the whole state, as in
 * `state("_menu", { open: false })`.
 *
 * @example
 * ```tsx
 * const signup = state("signup", { email: "" })
 *
 * <form data-signals={signup}>
 *   <input data-bind={signup.refs.email} />
 *   <small data-text={signup.errors.email} />
 * </form>
 *
 * const result = await read.validate(request, signup, schema)
 * if (result.issues) return reply.signals(signup.invalid(result.issues))
 * return reply.signals(signup.reset())
 * ```
 *
 * When a field's type is wider than its default, such as a union or an empty array, give the field
 * types first and the name after: `state<{ tags: string[] }>()("filters", { tags: [] })`.
 *
 * @param name Top-level signal name that holds the state. It cannot contain a dot.
 * @param defaults Initial signal values.
 * @throws {@link SignalNameError} When the name or a key in `defaults` is not a valid signal name.
 * @throws {TypeError} When `defaults` declares `_errors`, which every state already holds.
 */
export function state<T extends SignalState>(): <const Name extends string, Values extends T>(
  name: Name,
  defaults: Values & DeclaredFields<T, Values> & { readonly [errorsKey]?: never }
) => State<T, Name>
export function state<T extends SignalState, const Name extends string>(
  name: Name,
  defaults: T & { readonly [errorsKey]?: never }
): State<WidenSignalObject<T>, Name>
export function state(
  ...args: [] | [name: string, defaults: SignalState]
): AnyState | ((name: string, defaults: SignalState) => AnyState) {
  return args.length === 0 ? stateOf : stateOf(...args)
}

const stateOf = (name: string, defaults: SignalState): AnyState => {
  assertTopLevelSignalName(name)
  if (Object.hasOwn(defaults, errorsKey)) {
    throw new TypeError(
      `state(${JSON.stringify(name)}) declares ${errorsKey}. A state already holds its validation messages: read them with ${name}.errors and fill them with ${name}.invalid(issues).`
    )
  }
  return buildState(name, structuredClone(defaults))
}
