import type { SignalValue } from "../types.js"
import { ExprBase, raw, toJs, type Expr } from "./expression.js"

declare const signalTargetValue: unique symbol

/**
 * A typed signal reference that can receive values from a mutating Datastar attribute.
 *
 * @typeParam T Value that may be written to the signal.
 */
export interface SignalTarget<in T = never> {
  /** Contravariant phantom marker for values this signal can receive. */
  readonly [signalTargetValue]: (value: T) => void
}

/**
 * Authoring-time signal value accepted by Datastar authoring helpers.
 *
 * @remarks
 * This type can contain `Expr` values because it is rendered into Datastar client-side expression
 * source. Use `SignalValue` for strict runtime signal data that crosses the protocol boundary.
 */
export type SignalValueInput =
  | SignalValue
  | undefined
  | Expr<SignalValue | undefined>
  | readonly SignalValueInput[]
  | { readonly [key: string]: SignalValueInput }

/**
 * Authoring-time signal object accepted by `data-signals` JSX attributes and fetch action payload
 * overrides.
 */
export type SignalStateInput = Readonly<Record<string, SignalValueInput>>

/**
 * The camelCase name an agent most likely meant, such as "firstName" for "first-name", or
 * `undefined` when joining the words would not give a valid name.
 */
export const camelCaseName = (name: string): string | undefined => {
  const joined = name.replace(/[^A-Za-z0-9_]+([A-Za-z0-9])?/g, (_, next: string | undefined) =>
    next === undefined ? "" : next.toUpperCase()
  )
  return /^_?[A-Za-z][A-Za-z0-9_]*$/.test(joined) ? joined : undefined
}

/**
 * Error thrown when a signal name cannot be represented by Datastar Kit helpers. The message says
 * why and suggests a name that works.
 */
export class SignalNameError extends Error {
  constructor(readonly signalName: string) {
    const suggestion = camelCaseName(signalName)
    super(
      `Invalid signal name ${JSON.stringify(signalName)}: a state, field or ref name is one word of ` +
        "letters, digits and _, starting with a letter, or with _ and a letter to keep it in the " +
        "browser. Datastar would rename a dash or split at a dot." +
        (suggestion === undefined ? "" : ` Use ${JSON.stringify(suggestion)} instead.`)
    )
  }
}

const signalNamePattern = /^_?[A-Za-z][A-Za-z0-9_]*(\._?[A-Za-z][A-Za-z0-9_]*)*$/

const assertSignalName = (name: string): void => {
  if (!signalNamePattern.test(name)) {
    throw new SignalNameError(name)
  }
}

/** A signal of its own, such as a state or a ref: one name with no dot. */
export const assertTopLevelSignalName = (name: string): void => {
  if (name.includes(".")) throw new SignalNameError(name)
  assertSignalName(name)
}

/** The top-level signal a path sits under: `form` for `form.email`. */
export const rootOf = (path: string): string => path.split(".", 1)[0] ?? path

/**
 * A typed reference to a Datastar signal.
 *
 * @typeParam T Runtime value stored at this signal path.
 * @typeParam Name Signal path represented by this reference.
 */
export class Signal<T, Name extends string = string>
  extends ExprBase<T>
  implements SignalTarget<T>
{
  declare readonly [signalTargetValue]: (value: T) => void

  constructor(readonly name: Name) {
    super([name])
    assertSignalName(name)
  }

  // An action writes the signal without showing it, so it reads only the signal's top-level name.
  private written(): readonly string[] {
    return [rootOf(this.name)]
  }

  toDatastarExpression(): string {
    return `$${this.name}`
  }

  /**
   * An action that sets this signal to a value: `data-on:click={dialog.refs.open.set(false)}`.
   * Use `client(...)` for anything more than one assignment. An element ref is set by `data-ref`,
   * so it has no `set`.
   */
  set(value: T extends Element ? never : T): Expr<void> {
    return raw(`${this.toDatastarExpression()} = ${toJs(value)}`, this.written())
  }

  /** An action that flips this boolean signal: `data-on:click={ui.refs.help.toggle()}`. */
  toggle(this: Signal<boolean, Name>): Expr<void> {
    return raw(`${this.toDatastarExpression()} = !${this.toDatastarExpression()}`, this.written())
  }
}

/**
 * A typed reference to a signal holding an element, which `data-ref={ref}` sets.
 *
 * @typeParam E Element the signal holds.
 * @typeParam Name Signal name.
 */
export type Ref<E, Name extends string = string> = Signal<E, Name>

/**
 * Declares a signal that holds an element. Name the tag it points at: `data-ref={ref}` then fits
 * only that element, and a `client(...)` function that lists the ref gets the element as
 * `$.<name>`, typed.
 *
 * @example
 * ```tsx
 * const search = ref("searchInput", "input")
 *
 * <input data-ref={search} />
 * <button data-on:click={client([search], ({ $ }) => $.searchInput.focus())}>Search</button>
 * ```
 *
 * @param name Signal name. It cannot contain a dot.
 * @param tag The element's tag, which types the signal; it is not rendered.
 * @throws {@link SignalNameError} When the name is not a valid signal name or contains a dot.
 */
export const ref = <const Name extends string, Tag extends keyof HTMLElementTagNameMap>(
  name: Name,
  tag: Tag
): Ref<HTMLElementTagNameMap[Tag], Name> => {
  void tag
  assertTopLevelSignalName(name)
  return new Signal(name)
}
