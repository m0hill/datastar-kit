import { isBigInt, isBoolean, isFunction, isNumber, isObject, isText } from "../values.js"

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

/**
 * Error thrown when an expression is turned into a string, such as `${form.refs.name}` in a
 * template literal or as a child element. The page would show the expression's source, not its
 * value.
 */
export class ExpressionTextError extends Error {
  constructor(readonly source: string) {
    super(
      `The expression ${source} was turned into a string, so the page would show its source instead of its value. Show a value with data-text={...}, build text in the browser with client(...), and put expressions only in data-* attributes.`
    )
  }
}

export abstract class ExprBase<T = unknown> implements Expr<T> {
  declare readonly [expressionValue]: T

  /**
   * @param reads The signals this expression reads, so a page can check itself against them:
   *   each a signal's path, such as `form.email`, or only its top-level name, `form`, when the
   *   expression does not say which field.
   */
  constructor(private readonly reads: readonly string[]) {}

  abstract toDatastarExpression(): string

  /** @internal The signals this expression reads, as paths or top-level names. */
  signalReads(): readonly string[] {
    return this.reads
  }

  toString(): never {
    throw new ExpressionTextError(this.toDatastarExpression())
  }

  [Symbol.toPrimitive](): never {
    throw new ExpressionTextError(this.toDatastarExpression())
  }
}

class RawExpr<T = unknown> extends ExprBase<T> {
  constructor(
    private readonly code: string,
    reads: readonly string[]
  ) {
    super(reads)
  }

  toDatastarExpression(): string {
    return this.code
  }
}

/** Expression source built from values that read the signals `reads`. */
export const raw = <T = unknown>(code: string, reads: readonly string[]): Expr<T> =>
  new RawExpr<T>(code, reads)

export const isExpr = (value: unknown): value is Expr => value instanceof ExprBase

const isPlainObject = (value: unknown): boolean => {
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

// Datastar scans expression text before running it: it splits at semicolons, rewrites `$name` and
// `@name(` even inside strings on some versions, reads `\"` as an escaped quote even after an
// escaped backslash, and on 1.0.0 to 1.0.2 cuts out text between the markers 🖕JS_ and _DS🚀. These
// escapes mean the same characters to JavaScript and give the scan nothing to find.
const scannedCharacters: ReadonlyMap<string, string> = new Map([
  ["\\\\", "\\u005c"],
  ["@", "\\u0040"],
  ["$", "\\u0024"],
  [";", "\\u003b"],
  ["\u{1F595}", "\\ud83d\\udd95"],
  ["\u{1F680}", "\\ud83d\\ude80"]
])

// A JSON string literal, which is valid JavaScript, with the characters Datastar scans escaped.
// JSON writes one backslash as `\\`; no other escape it writes has a backslash second, so matching
// pairs from the left finds exactly the literal backslashes.
const stringLiteral = (text: string): string =>
  JSON.stringify(text).replaceAll(
    /\\\\|[@$;\u{1F595}\u{1F680}]/gu,
    (match) => scannedCharacters.get(match) ?? match
  )

export const toJs = (value: ExprInput<unknown>): string => {
  if (isExpr(value)) {
    return value.toDatastarExpression()
  }

  if (value === undefined) {
    return "undefined"
  }

  if (isNumber(value) && !Number.isFinite(value)) {
    throw new TypeError(
      `Cannot serialize ${value} as a Datastar expression. Send a finite number or null.`
    )
  }

  if (isText(value)) {
    return stringLiteral(value)
  }

  if (isNumber(value) || isBoolean(value) || value === null) {
    return JSON.stringify(value)
  }

  if (value instanceof RegExp) {
    return `new RegExp(${stringLiteral(value.source)}, ${stringLiteral(value.flags)})`
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => toJs(item)).join(", ")}]`
  }

  if (isObject(value)) {
    if (!isPlainObject(value)) {
      throw new TypeError(
        `Cannot serialize a ${value.constructor.name} as a Datastar expression. Pass plain data or a state ref; convert dates and other objects to strings or numbers first.`
      )
    }
    return `{${Object.entries(value)
      .map(([key, item]) => `${stringLiteral(key)}: ${toJs(item)}`)
      .join(", ")}}`
  }

  if (isBigInt(value)) {
    return `${value}n`
  }

  if (isFunction(value)) {
    throw new TypeError(
      "Cannot serialize a function as a Datastar expression. If you passed a state, pass one of its refs instead."
    )
  }

  // Only a symbol is left.
  throw new TypeError("Cannot serialize a symbol as a Datastar expression.")
}

/**
 * Raw Datastar expression source, for what typed values cannot express, such as an action from
 * your own Datastar plugin. Nothing checks it: a typo fails only in the browser, and it is typed
 * to fit any attribute. Prefer a state ref, `client(...)`, or a fetch action such as `post(url)`.
 *
 * @example
 * ```tsx
 * <canvas data-init={unsafeExpression("@drawChart(el)")} />
 * ```
 *
 * @typeParam T What the expression evaluates to, if you want to state it.
 * @param code Datastar expression source, used as written.
 */
export const unsafeExpression = <T = never>(code: string): Expr<T> => raw<T>(code, [])
