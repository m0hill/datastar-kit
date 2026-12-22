import type { AnyState, SentKey } from "./ds/state.js"
import type { StandardSchemaV1 } from "./standard-schema.js"
import type { SignalState } from "./types.js"

/**
 * Error thrown when a Datastar signal payload cannot be parsed as JSON.
 */
export class SignalParseError extends Error {
  /**
   * @param input The raw signal payload that failed to parse.
   * @param options Error options forwarded to the native `Error` constructor.
   */
  constructor(
    readonly input: string,
    options: { readonly cause?: unknown } = {}
  ) {
    super("Invalid Datastar signal JSON", options)
  }
}

/**
 * Error thrown when parsed Datastar signals are not a JSON object signal tree.
 */
export class SignalShapeError extends Error {
  /**
   * @param input Parsed JSON payload with an invalid signal-state shape.
   */
  constructor(readonly input: unknown) {
    super("Datastar signals must be a JSON object")
  }
}

const sendsSignalsInQuery = (method: string): boolean => {
  const upper = method.toUpperCase()
  return upper === "GET" || upper === "DELETE"
}

/** The parts of a request that can carry Datastar signals. */
export interface SignalSource {
  /** HTTP method, in any case. */
  readonly method: string
  /** Absolute URL or path with query string; only its `datastar` query parameter is read. */
  readonly url: string
  /** Body text, ignored for `GET` and `DELETE`. Empty means no signals. */
  readonly body: string
}

/**
 * Parses Datastar signals from a request a server has already read: the `datastar` query
 * parameter for `GET` and `DELETE`, or the body otherwise.
 *
 * @param source The request's method, URL, and body text.
 * @returns Parsed Datastar signal state.
 * @throws {@link SignalParseError} When the Datastar signal payload is not valid JSON.
 * @throws {@link SignalShapeError} When the parsed payload is not a JSON object signal tree.
 */
export function parseSignals(source: SignalSource): SignalState {
  const payload = sendsSignalsInQuery(source.method)
    ? new URL(source.url, "http://localhost").searchParams.get("datastar")
    : source.body
  const raw = payload === null || payload.length === 0 ? "{}" : payload
  let input: SignalState
  try {
    input = JSON.parse(raw)
  } catch (cause) {
    throw new SignalParseError(raw, { cause })
  }

  // Valid JSON text that starts with "{" is an object; application schemas own anything deeper.
  if (!raw.trimStart().startsWith("{")) {
    throw new SignalShapeError(input)
  }

  return input
}

// A body can be read once, so each request's body is kept here for the next reader. Every call
// still parses its own copy, so one reader cannot change what another sees.
const bodies = new WeakMap<Request, Promise<string>>()

const bodyOf = (request: Request): Promise<string> => {
  const known = bodies.get(request)
  if (known !== undefined) return known
  const body = request.text()
  bodies.set(request, body)
  return body
}

/**
 * Parses every Datastar signal a request sent.
 *
 * To read the signals of one `state(...)`, use {@link validate}. Both can be called any number of
 * times on one request, for example to read two states.
 *
 * Unless the method is `GET` or `DELETE`, this reads the request's body, which a `Request` gives
 * out once: afterwards `request.text()`, `request.json()` and `request.clone()` fail. To use the
 * body yourself as well, read it first and pass the text to {@link parseSignals}.
 *
 * @param request Native request received by a Datastar action handler.
 * @returns Parsed Datastar signal state.
 * @throws {@link SignalParseError} When the Datastar signal payload is not valid JSON.
 * @throws {@link SignalShapeError} When the parsed payload is not a JSON object signal tree.
 */
export async function signals(request: Request): Promise<SignalState> {
  const body = sendsSignalsInQuery(request.method) ? "" : await bodyOf(request)
  return parseSignals({ method: request.method, url: request.url, body })
}

/** What a reader's `schema` parameter shows when the schema reads fields the browser never sends. */
export interface SchemaFieldsNotSent<Fields> {
  readonly fieldsNotSent: Fields
}

type FieldPath<Path extends string, Key extends string> = Path extends "" ? Key : `${Path}.${Key}`

// Datastar filters object paths, but an array travels whole, including local-looking item keys.
type SentKeys<Value, InArray extends boolean> = Value extends SignalState
  ? InArray extends true
    ? keyof Value
    : SentKey<Value>
  : never

type FieldValue<Value, Key> = Value extends SignalState ? Value[Key & keyof Value] : never

type ObjectFields<Value, Input, Path extends string, InArray extends boolean, Seen> = {
  [Key in keyof Input & string]-?: Key extends SentKeys<Value, InArray>
    ? UnsentFields<FieldValue<Value, Key>, Input[Key], FieldPath<Path, Key>, InArray, Seen>
    : FieldPath<Path, Key>
}[keyof Input & string]

// Check overlap before distributing over schema alternatives. A validator can narrow a string
// to an enum, accept either text or numbers, or take unknown input for coercion.
// Recursive schemas revisit the same pair of types at ever longer paths. Check each pair once.
type UnsentFields<
  Value,
  Input,
  Path extends string = "",
  InArray extends boolean = false,
  Seen = never
> = [Value, Input] extends Seen
  ? never
  : unknown extends Input
    ? never
    : [Value & Input] extends [never]
      ? Path
      : Input extends readonly (infer Item)[]
        ? [Extract<Value, readonly unknown[]>] extends [readonly (infer Entry)[]]
          ? UnsentFields<Entry, Item, `${Path}[]`, true, Seen | [Value, Input]>
          : never
        : Input extends object
          ? string extends keyof Input
            ? never
            : [NonNullable<Value>] extends [SignalState]
              ? ObjectFields<Value, Input, Path, InArray, Seen | [Value, Input]>
              : never
          : never

/** Checks the schema's input paths against the signals sent for a state, before transforms. */
export type SchemaFieldCheck<T extends SignalState, Input> = [UnsentFields<T, Input>] extends [
  never
]
  ? unknown
  : SchemaFieldsNotSent<UnsentFields<T, Input>>

/**
 * Accepts a state only when the browser sends it: a state whose name starts with `_` stays in the
 * browser, so reading it is a type error whose message names the rule, instead of a validation
 * that can never pass.
 */
export type StateNameCheck<Name extends string> = Name extends `_${string}`
  ? {
      readonly [Message in `The state ${Name} starts with an underscore, so the browser never sends it. Rename it without the underscore to read it on the server.`]: never
    }
  : unknown

/**
 * Decodes the signals of one `state(...)` from a request and validates them with any Standard
 * Schema validator. The schema describes the state's own fields, and issue paths are relative to
 * the state, so they line up with its keys. When the request sent none of the state's signals,
 * the schema receives `undefined` and reports that as an issue. The default request excludes
 * state and field names starting with `_`, including nested paths. Arrays travel as whole values.
 * Like {@link signals}, it reads the request's body, so nothing else can read the body afterwards.
 *
 * @param request Native request received by a Datastar action handler.
 * @param state State whose signals to validate.
 * @param schema Any Standard Schema validator, such as a Zod, Valibot, or ArkType schema.
 * @returns The schema's result: the typed output as `value`, or its `issues`.
 * @throws {@link SignalParseError} When the Datastar signal payload is not valid JSON.
 * @throws {@link SignalShapeError} When the parsed payload is not a JSON object signal tree.
 */
export async function validate<
  T extends SignalState,
  const Name extends string,
  Schema extends StandardSchemaV1
>(
  request: Request,
  state: AnyState<T> & { readonly name: Name } & StateNameCheck<Name>,
  schema: Schema & SchemaFieldCheck<T, StandardSchemaV1.InferInput<Schema>>
): Promise<StandardSchemaV1.Result<StandardSchemaV1.InferOutput<Schema>>> {
  const all = await signals(request)
  return schema["~standard"].validate(all[state.name])
}

/**
 * One validation problem, as `validate` returns it and `state.invalid` takes it. Build one by hand
 * for a check the schema cannot make, such as a taken username: a `path` names the field it
 * belongs to, and an issue without one is about the whole form.
 */
export type Issue = StandardSchemaV1.Issue

/** Validation messages grouped by path, as returned by `flattenIssues()`. */
export interface FlattenedIssues {
  /** Messages from issues with no path. */
  readonly form: string[]
  /** Messages keyed by dot path, such as `"email"`, `"address.city"`, or `"tags.1"`. */
  readonly fields: Partial<Record<string, string[]>>
}

const dotPath = (issue: StandardSchemaV1.Issue): string | undefined =>
  issue.path?.length
    ? issue.path
        .map((segment) => String(segment instanceof Object ? segment.key : segment))
        .join(".")
    : undefined

/**
 * Groups Standard Schema issues by dot path, in the shape of Zod's `flattenError`.
 *
 * @param issues Issues from `read.validate` or any Standard Schema validator.
 * @returns Messages grouped into `form` and `fields`, in issue order.
 */
export const flattenIssues = (issues: readonly StandardSchemaV1.Issue[]): FlattenedIssues => {
  const form: string[] = []
  const fields: Partial<Record<string, string[]>> = {}
  for (const issue of issues) {
    const path = dotPath(issue)
    if (path === undefined) form.push(issue.message)
    else (fields[path] ??= []).push(issue.message)
  }
  return { form, fields }
}
