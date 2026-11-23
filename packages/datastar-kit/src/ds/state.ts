import type { SignalState, SignalValue } from "../types.js"
import { assertSignalName, Signal, SignalNameError } from "./signals.js"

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

type StatePatchValue<Value extends SignalValue> = [Value] extends [readonly SignalValue[]]
  ? Value | null
  : [Value] extends [SignalState]
    ? StatePatch<Value> | null
    : Value | null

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

const stateDefaults: unique symbol = Symbol("datastar-kit.state-defaults")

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
  patch(values: StatePatch<T>): SignalState
  /** Returns the default state, under the state's name, optionally deep-merged with overrides. */
  reset(overrides?: StatePatch<T>): SignalState
  /**
   * Returns this state with other starting values, for `data-signals` on a page whose first
   * render depends on backend data: `data-signals={profile.from({ name: user.name })}`.
   */
  from(values: StatePatch<T>): State<T, Name>
}

/** Any `state(...)` helper, whatever its fields. `data-signals` and the request readers take it. */
export type AnyState<T extends SignalState = SignalState> = Pick<
  State<T>,
  "name" | typeof stateDefaults
>

export const isState = (value: unknown): value is AnyState =>
  typeof value === "object" && value !== null && stateDefaults in value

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

const isSignalObject = (value: SignalValue): value is SignalState =>
  typeof value === "object" && value !== null && !Array.isArray(value)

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

const assertStateKey = (key: string): void => {
  if (key.includes(".")) {
    throw new SignalNameError(key)
  }

  assertSignalName(key)
}

type SignalRefTree = { readonly [key: string]: Signal<SignalValue> | SignalRefTree }

const buildRefs = (value: SignalState, prefix = ""): SignalRefTree =>
  Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      assertStateKey(key)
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
  const initialWith = (values: StatePatch<T> | undefined): SignalState =>
    values === undefined
      ? structuredClone(initial)
      : // SAFETY: every StatePatch value is a SignalValue or null; TypeScript cannot prove that for
        // a generic mapped type.
        mergeSignalState(initial, values as SignalState)

  return {
    name,
    [stateDefaults]: initial,
    refs,
    patch(values) {
      // SAFETY: as in initialWith(), StatePatch values are always SignalValues or null.
      return { [name]: structuredClone(values as SignalState) }
    },
    from(values) {
      // SAFETY: a StatePatch<T> only holds T's keys with T's value types, so merging it keeps T.
      return buildState(name, initialWith(values) as T)
    },
    reset(overrides) {
      return { [name]: initialWith(overrides) }
    }
  }
}

/**
 * Creates a typed helper for one named piece of signal state.
 *
 * Every signal in the state lives under `name`, so `state("signup", { email: "" })` owns
 * `$signup.email` and nothing else. Put a state on the page with `data-signals={state}`, which
 * sets its initial values without overwriting ones the browser already has; when those values
 * come from backend data, use `data-signals={state.from(values)}`. Read it back from a
 * request with `read.validate(request, state, schema)`, and change it with `patch` or `reset`.
 *
 * @example
 * ```tsx
 * const signup = state("signup", { email: "", errors: { email: "" } })
 *
 * <form data-signals={signup}>
 *   <input data-bind={signup.refs.email} />
 *   <small data-text={signup.refs.errors.email} />
 * </form>
 *
 * reply.signals(signup.patch({ errors: { email: "Enter a valid email" } }))
 * reply.signals(signup.reset())
 * ```
 *
 * When you pass the field types explicitly, pass the name as the second type argument:
 * `state<{ tags: string[] }, "filters">("filters", { tags: [] })`.
 *
 * @param name Top-level signal name that holds the state. It cannot contain a dot.
 * @param defaults Initial signal values.
 * @throws {@link SignalNameError} When the name or a key in `defaults` is not a valid signal name.
 */
export const state = <T extends SignalState, const Name extends string>(
  name: Name,
  defaults: T
): State<WidenSignalObject<T>, Name> => {
  assertStateKey(name)
  // SAFETY: WidenSignalObject<T> only widens literal types, so the cloned defaults still match it.
  return buildState(name, structuredClone(defaults) as WidenSignalObject<T>)
}
