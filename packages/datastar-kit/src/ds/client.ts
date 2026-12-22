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
 * it runs, with a `ReferenceError` that names the variable. The lint rule
 * `datastar-kit/no-server-capture` reports it while you type.
 *
 * The attribute holds the function's body, with what it destructures bound in front, and Datastar
 * compiles it like any expression. So a page in Datastar's CSP mode needs no `'unsafe-eval'` for it.
 * `$name` and `@name(` are written as the escapes `\u0024name` and `\u0040name(`, which mean the same
 * everywhere except in the raw text a tagged template such as `String.raw` reads.
 */
import type { SignalState, SignalValue } from "../types.js"
import { isFunction } from "../values.js"
import type { RunsAs } from "./attribute-metadata.js"
import { ExprBase, toJs, type Expr } from "./expression.js"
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
  /** An explicit exclude pattern replaces the default exclusion of underscore paths. */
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

// The marker Datastar 1.0.0 to 1.0.2 swap text back in at, which no escape can hide.
const datastarMarker = /\u{1F595}JS_|_DS\u{1F680}/u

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
  if (datastarMarker.test(source)) {
    throw new ClientFunctionError(
      "Datastar 1.0.0 to 1.0.2 swap text back in where the source holds 🖕JS_ or _DS🚀. Build that text from parts instead."
    )
  }
  if (bundlerHelper.test(source)) {
    throw new ClientFunctionError(
      `The bundler added helper code to this function, which the browser does not have: ${source.slice(0, 120)}`
    )
  }
  return source
}

const eventOn = (runsAs: RunsAs): string => (runsAs === "signalPatch" ? "patch" : "evt")

const isFetchMethod = (key: string): key is FetchMethod => Object.hasOwn(fetchActions, key)

const fetchMethods = Object.keys(fetchActions).filter(isFetchMethod)

// Datastar rewrites only literal `@name(` calls, so each method is spelled out.
const action = (method: FetchMethod): string => `(u,o)=>@${fetchActions[method]}(u,o)`

// What Datastar's code calls each context key, or undefined for a key client(...) does not pass.
const contextValue = (key: string, runsAs: RunsAs): string | undefined => {
  if (key === "$" || key === "el") return key
  if (key === "evt") return eventOn(runsAs)
  return isFetchMethod(key) ? action(key) : undefined
}

// Datastar rewrites `$name` into a signal read and `@name(` into an action call, in some versions
// even inside strings, templates and regexes. Written as escapes they mean the same to JavaScript,
// in an identifier, string, template or regex alike, and give Datastar nothing to rewrite. A pair
// starting with a backslash is consumed first, so an escaped `\$` becomes the escape `\x24`.
const escaped = (source: string): string =>
  source.replaceAll(/\\[^]|\$(?=\w)|@(?=[A-Za-z_$][\w$]*\()/g, (match) => {
    if (match === "$") return "\\u0024"
    if (match === "@") return "\\u0040"
    return match === "\\$" ? "\\x24" : match
  })

// A name in source escaped() has already run on, where `$` may be written `\u0024`.
const identifier = String.raw`(?:[A-Za-z_$]|\\u0024)(?:[\w$]|\\u0024)*`

// `({ $, el: t, post }, { id }) =>`: a context pattern and an args pattern, each a flat object
// pattern of plain names, which is what a function written for client(...) almost always has. The
// whitespace and comments after `=>` go too, so the body starts at its first token.
const arrowHead =
  /^\(\s*(?:\{([^{}]*)\}\s*(?:,\s*\{([^{}]*)\}\s*)?)?\)\s*=>(?:\s|\/\/[^\n]*\n|\/\*[^]*?\*\/)*/
const patternEntry = new RegExp(`^(${identifier})(?:\\s*:\\s*(${identifier}))?$`)

// Each `key` or `key: alias` of a flat object pattern, or undefined when it holds anything else.
const entriesOf = (pattern: string): Array<{ key: string; name: string }> | undefined => {
  const entries: Array<{ key: string; name: string }> = []
  for (const text of pattern.split(",")) {
    if (text.trim() === "") continue
    const match = patternEntry.exec(text.trim())
    if (match === null) return undefined
    const key = match[1] ?? ""
    entries.push({ key, name: match[2] ?? key })
  }
  return entries
}

// What a binding's value reads, an action's `evt` included, so no binding may take one of these.
const datastarNames = (runsAs: RunsAs): ReadonlySet<string> =>
  new Set(["$", "el", "evt", "__action", ...(runsAs === "signalPatch" ? ["patch"] : [])])

// How Datastar splits the code of a value attribute, unless on 1.0.5 the code starts with
// `return`: the regex in the compile function of every vendored 1.0 release, which calls
// `__action`. It joins the parts back with semicolons and returns the last one. The split misreads
// some strings, regexes and comments, but it never splits text it reads as `(() => {...})()`.
const valueParts =
  /(?:\/(?:\\\/|[^/])*\/|"(?:\\"|[^"])*"|'(?:\\'|[^'])*'|`(?:\\`|[^`])*`|\(\s*(?:(?:function)\s*\(\s*\)|(?:\(\s*\))\s*=>)\s*(?:\{[\s\S]*?\}|[^;){]*)\s*\)\s*\(\s*\)|[^;])+/gm

// Whether Datastar, on a value attribute, runs `code` whole and returns its value. It returns a
// part as written when the part starts with `return`, even as part of a longer name.
const keptAsValue = (code: string): boolean => {
  const parts = code.match(valueParts) ?? []
  return parts.length === 1 && parts[0] === code && !code.startsWith("return")
}

/**
 * What runs a function: names to bind, then a body that is either one expression or a `{ ... }`
 * block of statements.
 */
type Code = { readonly bindings: readonly string[]; readonly body: string }

/**
 * The function's body with what it destructures bound in front, so the attribute holds the body
 * Datastar runs instead of a call to the function: `({ el }) => el.focus()` becomes
 * `el.focus()`, since Datastar names the element `el` too. Undefined when the function has another
 * shape, or a binding would change what a name means.
 */
const inlined = (
  source: string,
  args: ClientArgs | undefined,
  runsAs: RunsAs
): Code | undefined => {
  const head = arrowHead.exec(source)
  if (head === null) return undefined
  const context = entriesOf(head[1] ?? "")
  const passed = entriesOf(head[2] ?? "")
  if (context === undefined || passed === undefined) return undefined

  const bindings: string[] = []
  const names = passed.map(({ name }) => name)
  for (const { key, name } of context) {
    const value = contextValue(key, runsAs)
    if (value === undefined) return undefined
    if (name === value) continue
    bindings.push(`${name}=${value}`)
    names.push(name)
  }
  if (head[2] !== undefined) bindings.push(`{${head[2]}}=${toJs(args ?? {})}`)
  const reserved = datastarNames(runsAs)
  if (names.some((name) => reserved.has(name)) || new Set(names).size !== names.length) {
    return undefined
  }

  const body = source.slice(head[0].length).trim()
  // A `var` in the body hoists to the bindings' block, where one sharing a binding's name is a
  // SyntaxError.
  if (bindings.length > 0 && /\bvar\b/.test(body)) return undefined
  // As a statement, an expression starting with one of these would read as a declaration.
  if (/^(?:async\s+function|function|class|let)\b/.test(body)) return undefined
  return { bindings, body }
}

// The whole function, called with what it may destructure. A function gets only the fetch actions
// its source names, bound before the source: Datastar 1.0.4 and later skip text they read as a
// string, and an odd quote in the source, such as in a regex, would hide an `@post(` after it.
// The bindings take names Datastar's code does not use, so `patch` stays the applied patch.
const called = (source: string, args: ClientArgs | undefined, runsAs: RunsAs): Code => {
  const methods = fetchMethods.filter((method) => new RegExp(`\\b${method}\\b`).test(source))
  const context = [
    "$",
    "el",
    runsAs === "signalPatch" ? "evt:patch" : "evt",
    ...methods.map((method) => `${method}:__${method}`)
  ]
  return {
    bindings: methods.map((method) => `__${method}=${action(method)}`),
    body: `(${source})({${context.join(",")}},${toJs(args ?? {})})`
  }
}

// The code as statements, with its bindings in a block of their own: a body declaring a name a
// binding reads, such as `$`, does not reach the binding's value.
const asStatements = ({ bindings, body }: Code): string =>
  bindings.length === 0 ? body : `{let ${bindings.join(",")};${body}}`

// The code as a value: the expression itself where Datastar's split leaves it whole, else one call
// the split cannot cut, returning what the body returns. The newline ends a line comment the
// expression may end with.
const asValue = ({ bindings, body }: Code): string => {
  const block = body.startsWith("{")
  if (bindings.length === 0 && !block && keptAsValue(body)) return body
  const prelude = bindings.length === 0 ? "" : `let ${bindings.join(",")};`
  return `(()=>{${prelude}${block ? body : `return (${body}\n)`}})()`
}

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
    reads: readonly string[]
  ) {
    super(reads)
  }

  toDatastarExpression(): string {
    return this.renderOn("value")
  }

  /**
   * The attribute value that runs this function, for an attribute that runs its code `runsAs`.
   *
   * @throws {@link ClientFunctionError} When Datastar would split the function's code, which holds
   *   an immediately called function of its own, on a value attribute.
   */
  renderOn(runsAs: RunsAs): string {
    const { bindings, body } =
      inlined(this.source, this.args, runsAs) ?? called(this.source, this.args, runsAs)
    // esbuild's `keepNames` calls `__name` to keep a function's name; the browser has none.
    const code = {
      bindings: this.source.includes("__name") ? ["__name=(f)=>f", ...bindings] : bindings,
      body
    }
    if (runsAs === "statements") return asStatements(code)
    const value = asValue(code)
    if (!keptAsValue(value)) {
      throw new ClientFunctionError(
        `Datastar would split this function at its semicolons, since it holds an immediately called function of its own. Move that function out, or call it with an argument: ${this.source.slice(0, 120)}`
      )
    }
    return value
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
    escaped(sourceOf(fn)),
    args,
    states.map((item) => item.name)
  )
