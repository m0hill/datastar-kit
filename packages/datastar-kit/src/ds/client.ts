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
 * around it. Pass server values in through `args`, which are serialized as JSON.
 *
 * The browser builds each function from its source with `Function(...)`, so a page that uses one
 * needs `'unsafe-eval'` in its Content-Security-Policy `script-src`, even in Datastar's CSP mode.
 */
import type { SignalState, SignalValue } from "../types.js"
import { ExprBase, type Expr } from "./expression.js"
import { signalRootsOf } from "./signal-roots.js"
import type { AnyState, ErrorsKey, State, StateErrorRefs } from "./state.js"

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
 * validation messages under `_errors`, and each listed ref's element under its name.
 */
export type SignalsOf<States extends ReadonlyArray<ClientSignals>> = [States[number]] extends [
  never
]
  ? Record<never, never>
  : UnionToIntersection<
      States[number] extends infer S
        ? S extends State<infer T extends SignalState, infer Name extends string>
          ? {
              [Key in Name]: Writable<T> & {
                [Errors in ErrorsKey]: Record<keyof StateErrorRefs<T>, string>
              }
            }
          : S extends Expr<infer E> & { readonly name: infer Name extends string }
            ? { readonly [Key in Name]: E }
            : never
        : never
    >

/** Options of a fetch action called from browser code. Values are browser values. */
export interface ClientFetchOptions {
  readonly contentType?: "json" | "form"
  readonly selector?: string | null
  readonly headers?: Readonly<Record<string, string>>
  readonly filterSignals?: { readonly include?: RegExp; readonly exclude?: RegExp }
  readonly payload?: Readonly<Record<string, SignalValue>>
  readonly openWhenHidden?: boolean
}

type FetchAction = (url: string, options?: ClientFetchOptions) => Promise<void>

const fetchMethods = ["get", "post", "put", "patch", "delete"] as const
const commandMethods = ["post", "put", "patch", "delete"] as const satisfies readonly FetchMethod[]

type FetchMethod = (typeof fetchMethods)[number]

/** The methods a command writes with. Reads belong to the page and its stream. */
export type CommandMethod = (typeof commandMethods)[number]

/**
 * A command bound to its params: plain JSON the browser can carry, such as in the args of a
 * `client(...)` function, where `send(target)` runs it.
 */
export interface CommandTarget {
  readonly method: CommandMethod
  readonly url: string
  /** Source of the regular expression that selects the signals the command sends. */
  readonly include: string
  /** `"form"` sends the closest form's fields instead of signals. */
  readonly contentType: "json" | "form"
}

/**
 * What a browser function receives besides its `args`, including one fetch action per method:
 * `get`, `post`, `put`, `patch`, and `delete`.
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
  /**
   * Runs a command bound on the server with `.at(params)` and passed in `args`. It sends the
   * command's state to the command's URL with the command's method.
   */
  readonly send: (target: CommandTarget) => Promise<void>
}

/**
 * Values a function may receive from the server: anything JSON can carry, and bound commands for
 * `send`.
 */
export type ClientArgs = Readonly<Record<string, SignalValue | CommandTarget>>

/** The args as the browser function sees them: a bound command arrives as its plain target. */
export type ClientArgsIn<Args extends ClientArgs> = {
  readonly [Key in keyof Args]: Args[Key] extends CommandTarget ? CommandTarget : Args[Key]
}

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
const actions = fetchMethods
  .map((method) => `${method}: (url, options) => @${method}(url, options)`)
  .join(", ")

// Written as one expression, with no semicolon, for the same reason as below.
const send = `(target, options = target.contentType === "form" ? { contentType: "form" } : { filterSignals: { include: new RegExp(target.include) } }) => ${commandMethods
  .slice(1)
  .reduce(
    (otherwise, method) =>
      `target.method === "${method}" ? @${method}(target.url, options) : ${otherwise}`,
    `@${commandMethods[0]}(target.url, options)`
  )}`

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

// Datastar hands data-on-signal-patch its patch as `patch` and leaves `evt` undefined there; no
// other attribute declares `patch`, so `typeof` tells the two apart without a ReferenceError.
const eventOrPatch = 'typeof patch === "undefined" ? evt : patch'

// Keyed by a registered symbol, which no element id or global name can shadow.
const cache = 'globalThis[Symbol.for("datastar-kit.client")] ??= new Map()'

const call = (source: string, args: ClientArgs | undefined): string =>
  `return ((fns, code) => fns.get(code) ?? fns.set(code, Function("const __name = (target) => target; return " + decodeURIComponent(code))()).get(code))(${cache}, ${encode(
    `${source}\n//# sourceURL=${sourceName(source)}`
  )})({ $, el, evt: ${eventOrPatch}, ${actions}, send: ${send} }, JSON.parse(decodeURIComponent(${encode(
    JSON.stringify(args ?? {})
  )})))`

class ClientExpr<E, El, R> extends ExprBase implements ClientFn<E, El, R> {
  declare readonly [clientBase]: true
  declare readonly [clientSite]: (evt: E, el: El) => R

  constructor(
    private readonly code: string,
    roots: readonly string[]
  ) {
    super(roots)
  }

  toDatastarExpression(): string {
    return this.code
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
 * ```
 *
 * @param states The states whose signals the function reads or writes, and the refs whose elements
 *   it uses, each as `$.<name>`.
 * @param fn An arrow function or function expression. It runs in the browser, so it may only use
 *   its parameters and browser globals.
 * @param args Server values for the function, serialized as JSON. A bound command arrives as its
 *   target, for `send`.
 * @throws {@link ClientFunctionError} When `fn` is not a function expression, or a bundler added
 *   helper code to it that the browser does not have.
 */
export const client = <
  const States extends ReadonlyArray<ClientSignals>,
  E = undefined,
  El extends Element = Element,
  R = unknown,
  Args extends ClientArgs = Record<never, never>
>(
  states: States,
  fn: (context: ClientContext<SignalsOf<States>, E, El>, args: ClientArgsIn<Args>) => R,
  ...args: keyof Args extends never ? [args?: Args] : [args: Args]
): ClientFn<E, El, R> => {
  return new ClientExpr<E, El, R>(
    call(sourceOf(fn), args[0]),
    // A command in the args sends its own state, so the page must hold that state too.
    [...states.map((item) => item.name), ...signalRootsOf(args[0])]
  )
}
