/** Type-only brand for the value produced by a Datastar expression. */
export declare const expressionValue: unique symbol

/**
 * A value that can render itself as Datastar expression source.
 *
 * @typeParam T The JavaScript value produced when Datastar evaluates the expression.
 */
export interface Expr<out T = unknown> {
  /** Phantom type marker for the JavaScript value produced by this expression. */
  readonly [expressionValue]: T
  /** Serializes this value into Datastar expression source. */
  toDatastarExpression(): string
}

/**
 * Either a Datastar expression or a literal value accepted where that expression is expected.
 *
 * @typeParam T Literal value type accepted by the expression site.
 */
export type ExprInput<T> = Expr<T> | T

export abstract class ExprBase<T = unknown> implements Expr<T> {
  declare readonly [expressionValue]: T

  abstract toDatastarExpression(): string

  toString(): string {
    return this.toDatastarExpression()
  }
}

class RawExpr<T = unknown> extends ExprBase<T> {
  constructor(private readonly code: string) {
    super()
  }

  toDatastarExpression(): string {
    return this.code
  }
}

export const raw = <T = unknown>(code: string): Expr<T> => new RawExpr<T>(code)

export const isExpr = (value: unknown): value is Expr => value instanceof ExprBase

export const toJs = (value: ExprInput<unknown>): string => {
  if (isExpr(value)) {
    return value.toDatastarExpression()
  }

  if (value === undefined) {
    return "undefined"
  }

  if (typeof value === "string") {
    return JSON.stringify(value)
  }

  if (typeof value === "number" || typeof value === "boolean" || value === null) {
    return JSON.stringify(value)
  }

  if (value instanceof RegExp) {
    return `new RegExp(${JSON.stringify(value.source)}, ${JSON.stringify(value.flags)})`
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => toJs(item)).join(", ")}]`
  }

  if (typeof value === "object") {
    return `{${Object.entries(value)
      .map(([key, item]) => `${JSON.stringify(key)}: ${toJs(item)}`)
      .join(", ")}}`
  }

  if (typeof value === "bigint") {
    return `${value}n`
  }

  throw new TypeError(`Cannot serialize a ${typeof value} as a Datastar expression`)
}

/**
 * Raw Datastar expression source, for what typed values cannot express, such as an action from
 * your own Datastar plugin. Nothing checks it: a typo fails only in the browser, and it is typed
 * to fit any attribute. Prefer a state ref, `client(...)`, or `command(...)`.
 *
 * @example
 * ```tsx
 * <canvas data-init={unsafeExpression("@drawChart(el)")} />
 * ```
 *
 * @typeParam T What the expression evaluates to, if you want to state it.
 * @param code Datastar expression source, used as written.
 */
export const unsafeExpression = <T = never>(code: string): Expr<T> => raw<T>(code)
