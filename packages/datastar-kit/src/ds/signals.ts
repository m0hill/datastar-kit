import type { SignalValue } from "../types.js"
import { ExprBase, type Expr } from "./expression.js"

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
 * Error thrown when a signal name cannot be represented by Datastar Kit helpers.
 */
export class SignalNameError extends Error {
  constructor(readonly signalName: string) {
    super(`Invalid Datastar signal name: ${JSON.stringify(signalName)}`)
  }
}

const signalNamePattern = /^_?[A-Za-z][A-Za-z0-9_]*(\._?[A-Za-z][A-Za-z0-9_]*)*$/

export const assertSignalName = (name: string): void => {
  if (!signalNamePattern.test(name)) {
    throw new SignalNameError(name)
  }
}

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
    super()
    assertSignalName(name)
  }

  toDatastarExpression(): string {
    return `$${this.name}`
  }

  override signalRoots(): readonly string[] {
    return [this.name.split(".", 1)[0] ?? this.name]
  }

  /** Creates a typed child signal reference below this signal path. */
  path<Key extends keyof NonNullable<T> & string>(
    key: Key
  ): Signal<NonNullable<T>[Key], `${Name}.${Key}`> {
    return new Signal(`${this.name}.${key}`)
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
  if (name.includes(".")) throw new SignalNameError(name)
  return new Signal(name)
}
