// Test-only builders for raw expressions and free-standing signals. The public API offers neither:
// apps use state refs, client(...), command(...), ref(...), and unsafeExpression(...). Tests use
// these to reach rendering and runtime paths directly.
import { toJs, unsafeExpression, type Expr, type ExprInput } from "../src/ds/expression.js"
import { Signal } from "../src/ds/signals.js"
import type { SignalStateInput } from "../src/ds/signals.js"

export const signal = <T = unknown, Name extends string = string>(name: Name): Signal<T, Name> =>
  new Signal<T, Name>(name)

export const local = <T = unknown, Name extends string = string>(
  name: Name
): Signal<T, `_${Name}`> => new Signal<T, `_${Name}`>(`_${name}`)

/** Read-only, like a `data-computed` signal: an expression with a name. */
export const computed = <T = unknown, Name extends string = string>(
  name: Name
): Expr<T> & { readonly name: Name } => new Signal<T, Name>(name)

/** Expression source with interpolated values serialized as Datastar expressions. */
export const js = <T = unknown>(
  parts: TemplateStringsArray,
  ...values: ReadonlyArray<ExprInput<unknown>>
): Expr<T> =>
  unsafeExpression<T>(
    values.reduce<string>(
      (code, value, index) => `${code}${toJs(value)}${parts[index + 1] ?? ""}`,
      parts[0] ?? ""
    )
  )

/** Signals set from plain values, for tests that exercise Datastar itself rather than a state. */
export const rawSignals = (values: SignalStateInput): Expr<SignalStateInput> =>
  unsafeExpression<SignalStateInput>(toJs(values))
