import { raw, toJs, type Expr, type ExprInput } from "./expression.js"
import { resolveSignalFilter, type SignalFilter } from "./signal-filter.js"
import { signalRootsOf } from "./signal-roots.js"
import { camelCaseName, type SignalStateInput } from "./signals.js"

/**
 * Options accepted by Datastar fetch actions such as `@get()` and `@post()`.
 *
 * @see https://data-star.dev/reference/actions#get
 */
export interface FetchActionOptions {
  /** CSS selector for a form when `contentType` is `"form"`; `null` uses the closest form. */
  readonly selector?: string | null
  /** Headers sent with the fetch request. */
  readonly headers?: Readonly<Record<string, string>>
  /** Request encoding used by Datastar. @defaultValue `"json"` */
  readonly contentType?: "json" | "form"
  /** Signals included in JSON requests. */
  readonly filterSignals?: SignalFilter
  /** Whether `GET` streams stay open while the page is hidden. */
  readonly openWhenHidden?: boolean
  /** Explicit JSON signal payload sent instead of Datastar's filtered signal state. */
  readonly payload?: SignalStateInput
  /** Retry policy for failed requests. @defaultValue `"auto"` */
  readonly retry?: "auto" | "error" | "always" | "never"
  /** Initial retry interval in milliseconds. @defaultValue `1000` */
  readonly retryInterval?: number
  /** Multiplier applied to retry wait times. @defaultValue `2` */
  readonly retryScaler?: number
  /** Maximum wait between retries. @defaultValue `30000` */
  readonly retryMaxWait?: number
  /** Maximum retry attempt count. @defaultValue `10` */
  readonly retryMaxCount?: number
  /** Request cancellation behavior or a custom abort controller expression. @defaultValue `"auto"` */
  readonly requestCancellation?: "auto" | "cleanup" | "disabled" | Expr<AbortController>
}

const fetchOptionNames = {
  selector: true,
  headers: true,
  contentType: true,
  filterSignals: true,
  openWhenHidden: true,
  payload: true,
  retry: true,
  retryInterval: true,
  retryScaler: true,
  retryMaxWait: true,
  retryMaxCount: true,
  requestCancellation: true
} satisfies Record<keyof FetchActionOptions, true>

const isFetchOptionKey = (key: string): key is keyof FetchActionOptions =>
  Object.hasOwn(fetchOptionNames, key)

const fetchOptionKeys = Object.keys(fetchOptionNames).filter(isFetchOptionKey)

const fetchAction = (
  method: "get" | "post" | "put" | "patch" | "query" | "delete",
  url: string,
  options: FetchActionOptions = {}
): Expr<void> => {
  const rendered =
    options.filterSignals === undefined
      ? options
      : { ...options, filterSignals: resolveSignalFilter(options.filterSignals) }
  const entries = fetchOptionKeys
    .filter((key) => rendered[key] !== undefined)
    .map((key) => `${key}: ${toJs(rendered[key])}`)
  const args = entries.length === 0 ? toJs(url) : `${toJs(url)}, {${entries.join(", ")}}`
  return raw(`@${method}(${args})`, signalRootsOf(options))
}

export class ActionNameError extends Error {
  constructor(readonly actionName: string) {
    const suggestion = camelCaseName(actionName) ?? "myAction"
    super(
      `Invalid action name ${JSON.stringify(actionName)}: Datastar calls an action as @name(...), ` +
        `so the name must be a JavaScript identifier, such as ${JSON.stringify(suggestion)}. ` +
        "Use the same name where you register the action with Datastar's action(...)."
    )
  }
}

const actionNamePattern = /^[A-Za-z_$][\w$]*$/

const assertActionName = (name: string): void => {
  if (!actionNamePattern.test(name)) {
    throw new ActionNameError(name)
  }
}

/** Creates a Datastar `@get()` action expression. @see https://data-star.dev/reference/actions#get */
export const get = (url: string, options?: FetchActionOptions): Expr<void> =>
  fetchAction("get", url, options)

/** Creates a Datastar `@post()` action expression. @see https://data-star.dev/reference/actions#post */
export const post = (url: string, options?: FetchActionOptions): Expr<void> =>
  fetchAction("post", url, options)

/** Creates a Datastar `@put()` action expression. @see https://data-star.dev/reference/actions#put */
export const put = (url: string, options?: FetchActionOptions): Expr<void> =>
  fetchAction("put", url, options)

/** Creates a Datastar `@patch()` action expression. @see https://data-star.dev/reference/actions#patch */
export const patch = (url: string, options?: FetchActionOptions): Expr<void> =>
  fetchAction("patch", url, options)

/**
 * Creates a Datastar `@query()` action expression, which sends an HTTP `QUERY` request with the
 * signals in the request body. Requires Datastar 1.0.4 or newer.
 *
 * @see https://data-star.dev/reference/actions#query
 */
export const query = (url: string, options?: FetchActionOptions): Expr<void> =>
  fetchAction("query", url, options)

/** Creates a Datastar `@delete()` action expression. @see https://data-star.dev/reference/actions#delete */
export const del = (url: string, options?: FetchActionOptions): Expr<void> =>
  fetchAction("delete", url, options)

/**
 * Creates an expression for an app-defined Datastar action such as `@myAction(...)`.
 *
 * Register the browser action with Datastar's `action(...)` plugin API, then call it from
 * server-rendered attributes without writing the full inline expression string by hand.
 */
export const action = <T = unknown>(
  name: string,
  ...args: ReadonlyArray<ExprInput<unknown>>
): Expr<T> => {
  assertActionName(name)
  return raw(`@${name}(${args.map((arg) => toJs(arg)).join(", ")})`, signalRootsOf(args))
}
