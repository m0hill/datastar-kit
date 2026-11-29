/**
 * Browser code written as real TypeScript functions instead of expression strings.
 *
 * `client(states, fn, args?)` takes a function that runs in the browser. Where it is placed
 * decides its types: on `<dialog data-on:keydown={client(...)}>` the function gets
 * `evt: KeyboardEvent` and `el: HTMLDialogElement`, and on `data-show` it must return a value.
 * At render time the function's source is written into the Datastar attribute, so the browser
 * runtime is stock Datastar.
 *
 * The one rule: the function runs in the browser, so it cannot use variables from the server code
 * around it. Pass server values in through `args`, which are serialized as JSON. Nothing on the
 * server can see what a function captured, so one that breaks the rule fails in the browser, when
 * it runs, with a `ReferenceError` that names the variable and this fix. The lint rule
 * `datastar-kit/no-server-capture` reports it while you type.
 *
 * The browser builds each function from its source with `Function(...)`, so a page that uses one
 * needs `'unsafe-eval'` in its Content-Security-Policy `script-src`, even in Datastar's CSP mode.
 */
import type { SignalState, SignalValue } from "../types.js"
import { isFunction } from "../values.js"
import { ExprBase, type Expr } from "./expression.js"
import type { AnyState, ErrorsKey, IsBrowserOnly, State, StateErrorRefs } from "./state.js"

type Writable<T> = T extends readonly (infer Item)[]
  ? Item[]
  : T extends object
    ? { -readonly [Key in keyof T]: Writable<T[Key]> }
    : T

type UnionToIntersection<U> = (U extends unknown ? (value: U) => void : never) extends (
  value: infer I
) => void
  ? I
  : never

/** What a `client(...)` function can list: states, and refs to elements. */
export type ClientSignals = AnyState | ElementRef

type ElementRef = Expr<Element> & { readonly name: string }

/**
 * The `$` a function sees: each listed state's fields under the state's name, writable, with its
 * validation messages under `_errors` unless the state is browser-only, and each listed ref's
 * element under its name.
 */
export type SignalsOf<States extends ReadonlyArray<ClientSignals>> = [States[number]] extends [
  never
]
  ? Record<never, never>
  : UnionToIntersection<
      States[number] extends infer S
        ? S extends State<infer T extends SignalState, infer Name extends string>
          ? {
              [Key in Name]: Writable<T> &
                (IsBrowserOnly<Name> extends true
                  ? unknown
                  : { [Errors in ErrorsKey]: Record<keyof StateErrorRefs<T>, string> })
            }
          : S extends Expr<infer E> & { readonly name: infer Name extends string }
            ? { readonly [Key in Name]: E }
            : never
        : never
    >

/**
 * Options of a fetch action called from browser code: the same options as the top-level `get`,
 * `post` and the rest, with browser values. `filterSignals` takes regular expressions, since
 * states live on the server.
 */
export interface ClientFetchOptions {
  readonly contentType?: "json" | "form"
  readonly selector?: string | null
  readonly headers?: Readonly<Record<string, string>>
  readonly filterSignals?: { readonly include?: RegExp; readonly exclude?: RegExp }
  readonly payload?: Readonly<Record<string, SignalValue>>
  readonly openWhenHidden?: boolean
  readonly retry?: "auto" | "error" | "always" | "never"
  readonly retryInterval?: number
  readonly retryScaler?: number
  readonly retryMaxWait?: number
  readonly retryMaxCount?: number
  readonly requestCancellation?: "auto" | "cleanup" | "disabled" | AbortController
}

type FetchAction = (url: string, options?: ClientFetchOptions) => Promise<void>

// Each method under the name the top level exports, and the Datastar action it calls. `delete` is
// a reserved word, which a function could not destructure, so it is `del` here as at the top level.
const fetchActions = {
  get: "get",
  post: "post",
  put: "put",
  patch: "patch",
  del: "delete",
  query: "query"
} as const

type FetchMethod = keyof typeof fetchActions

/**
 * What a browser function receives besides its `args`, including the fetch actions `get`, `post`,
 * `put`, `patch`, `del` and `query`, named as at the top level.
 */
export interface ClientContext<Signals, E, El extends Element> extends Readonly<
  Record<FetchMethod, FetchAction>
> {
  /** The signals of the states the function lists, live and writable. */
  readonly $: Signals
  /** The element the attribute is on. */
  readonly el: El
  /**
   * The event being handled, typed from the `data-on:<event>` key. On `data-on-signal-patch` it is
   * the patch Datastar applied; elsewhere it is `undefined`.
   */
  readonly evt: E
}

/** Values a function may receive from the server: anything JSON can carry. */
export type ClientArgs = Readonly<Record<string, SignalValue>>

declare const clientBase: unique symbol
declare const clientSite: unique symbol

/** Any browser function, whatever attribute it was written for. */
export interface AnyClientFn {
  readonly [clientBase]: true
  toDatastarExpression(): string
}

/**
 * A browser function for an attribute that supplies event `E` and element `El` and expects a
 * result of type `R`. Attributes declare the site they offer, so the function's parameters are
 * typed from where it is placed, and a function written for one site fails on another.
 */
export interface ClientFn<in E, in El, out R = unknown> extends AnyClientFn {
  readonly [clientSite]: (evt: E, el: El) => R
}

export class ClientFunctionError extends Error {}

// Bundlers call helpers such as `__spreadValues`, `__awaiter` or `_ts_decorate`, and coverage tools
// add `cov_*` counters; none of them exist in the browser. `__name`, which esbuild's keepNames
// adds, only sets a name, so the browser gets its own copy of that one.
const bundlerHelper = /\b(?:__(?!name\b)[A-Za-z]\w*|_ts_\w+|cov_\w+)\s*\(/

const sourceOf = (fn: (...args: never[]) => unknown): string => {
  const source = fn.toString().trim()
  if (!/^(?:async\s*)?(?:\([^]*?\)|[A-Za-z_$][\w$]*)\s*=>|^(?:async\s+)?function\b/.test(source)) {
    throw new ClientFunctionError(
      "Pass an arrow function or a function expression. A method shorthand cannot be sent to the browser."
    )
  }
  if (source.includes("[native code]")) {
    throw new ClientFunctionError(
      "Pass the function itself. A bound or built-in function has no source to send to the browser."
    )
  }
  if (bundlerHelper.test(source)) {
    throw new ClientFunctionError(
      `The bundler added helper code to this function, which the browser does not have: ${source.slice(0, 120)}`
    )
  }
  return source
}

// Datastar rewrites only literal `@name(` calls, so each method is spelled out.
const actions = Object.entries(fetchActions)
  .map(([method, action]) => `${method}: (url, options) => @${action}(url, options)`)
  .join(", ")

// Datastar rewrites `$name` and `@name(` in expression text, and before 1.0.5 it splits value
// expressions at every semicolon. Text inside a string literal is left alone, so the function and
// its args travel as URI-encoded strings, which hold no quote, backslash or semicolon. The browser
// builds each function once, in global scope, so it can only reach what it is given.
const encode = (text: string): string => JSON.stringify(encodeURIComponent(text))

// A short stable name per function, so browser devtools list it as its own script.
const sourceName = (source: string): string => {
  let hash = 0x811c9dc5
  for (let index = 0; index < source.length; index += 1) {
    hash = Math.imul(hash ^ source.charCodeAt(index), 0x01000193)
  }
  return `datastar-kit/client-${(hash >>> 0).toString(36)}.js`
}

// Where Datastar puts what the function receives as `evt`. It hands data-on-signal-patch its patch
// as `patch` and leaves `evt` undefined there. The attribute decides which one is read when it
// renders: `patch` anywhere else would be a page global, such as an element with that id.
type EventParameter = "evt" | "patch"

// Keyed by a registered symbol, which no element id or global name can shadow.
const cache = 'globalThis[Symbol.for("datastar-kit.client")] ??= new Map()'

// Appended to the browser's ReferenceError, which already names the variable.
const captureHint =
  ". If it is a variable from your server code: a client(...) function runs in the browser, so pass the value in its args object, as client((context, { value }) => ..., { value })."

// What the browser builds once per function. Nothing on the server can see which variables a
// function captured, so a captured server variable fails here, when the function runs; the wrapper
// makes that error say why. `__name` is the one bundler helper a function may call.
const browserSource = (source: string): string =>
  [
    "const __name = (target) => target;",
    `const __explain = (error) => { throw error instanceof ReferenceError ? new ReferenceError(error.message + ${JSON.stringify(captureHint)}, { cause: error }) : error };`,
    `const __fn = ${source};`,
    "return (...params) => { try { const result = __fn(...params); return result instanceof Promise ? result.catch(__explain) : result } catch (error) { return __explain(error) } }",
    `//# sourceURL=${sourceName(source)}`
  ].join("\n")

const call = (source: string, args: ClientArgs | undefined, event: EventParameter): string =>
  `return ((fns, code) => fns.get(code) ?? fns.set(code, Function(decodeURIComponent(code))()).get(code))(${cache}, ${encode(
    browserSource(source)
  )})({ $, el, evt: ${event}, ${actions} }, JSON.parse(decodeURIComponent(${encode(
    JSON.stringify(args ?? {})
  )})))`

/** @internal A `client(...)` function, as the attribute it is placed on renders it. */
export class ClientExpr<E = unknown, El = unknown, R = unknown>
  extends ExprBase
  implements ClientFn<E, El, R>
{
  declare readonly [clientBase]: true
  declare readonly [clientSite]: (evt: E, el: El) => R

  constructor(
    private readonly source: string,
    private readonly args: ClientArgs | undefined,
    roots: readonly string[]
  ) {
    super(roots)
  }

  toDatastarExpression(): string {
    return call(this.source, this.args, "evt")
  }

  /** The expression for `data-on-signal-patch`, where `evt` is the patch Datastar applied. */
  toSignalPatchExpression(): string {
    return call(this.source, this.args, "patch")
  }
}

/**
 * Browser code for a Datastar attribute, written as a TypeScript function.
 *
 * The attribute types the function: `data-on:<event>` gives `evt` that event, every attribute
 * gives `el` the element it sits on, and value attributes such as `data-show` and `data-text`
 * check what it returns. `$` holds the listed states. Server values go in `args`.
 *
 * @example
 * ```tsx
 * <input
 *   data-bind={form.refs.title}
 *   data-on:keydown={client([form], ({ evt, el, $, post }, { id }) => {
 *     if (evt.key === "Escape") el.blur()
 *     if (evt.key === "Enter" && $.form.title.trim() !== "") post(`/issues/${id}/rename`)
 *   }, { id: issue.id })}
 * />
 * <ul data-show={client([menu], ({ $ }) => $.menu.open)} />
 * <input data-init={client(({ el }) => el.focus())} />
 * ```
 *
 * To only set or flip one signal, use the ref's `set(value)` or `toggle()` instead.
 *
 * @param states The states whose signals the function reads or writes, and the refs whose elements
 *   it uses, each as `$.<name>`. Leave it out when the function uses no signals.
 * @param fn An arrow function or function expression. It runs in the browser, so it may only use
 *   its parameters and browser globals.
 * @param args Server values for the function, serialized as JSON.
 * @throws {@link ClientFunctionError} When `fn` is not a function expression, or a bundler added
 *   helper code to it that the browser does not have.
 */
// A function written inline gets its event type from the attribute. One stored in a variable has
// no attribute yet, so its event is unknown, which lets it go on any attribute.
export function client<
  E = unknown,
  El extends Element = Element,
  R = unknown,
  Args extends ClientArgs = Record<never, never>
>(
  fn: (context: ClientContext<Record<never, never>, E, El>, args: Args) => R,
  ...args: keyof Args extends never ? [args?: Args] : [args: Args]
): ClientFn<E, El, R>
export function client<
  const States extends ReadonlyArray<ClientSignals>,
  E = unknown,
  El extends Element = Element,
  R = unknown,
  Args extends ClientArgs = Record<never, never>
>(
  states: States,
  fn: (context: ClientContext<SignalsOf<States>, E, El>, args: Args) => R,
  ...args: keyof Args extends never ? [args?: Args] : [args: Args]
): ClientFn<E, El, R>
export function client(
  first: ReadonlyArray<ClientSignals> | AnyFunction,
  second?: AnyFunction | ClientArgs,
  third?: ClientArgs
): AnyClientFn {
  if (isFunction(first)) return clientExpr([], first, isFunction(second) ? undefined : second)
  if (!isFunction(second))
    throw new ClientFunctionError("Pass the browser function after the states.")
  return clientExpr(first, second, third)
}

type AnyFunction = (...params: never[]) => unknown

const clientExpr = (
  states: ReadonlyArray<ClientSignals>,
  fn: AnyFunction,
  args: ClientArgs | undefined
): AnyClientFn =>
  new ClientExpr(
    sourceOf(fn),
    args,
    states.map((item) => item.name)
  )
