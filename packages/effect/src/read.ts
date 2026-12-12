import { read, type AnyState, type SignalState } from "datastar-kit"
import { Data, Effect, Schema, SchemaIssue } from "effect"
import {
  HttpServerRequest,
  HttpServerRespondable,
  HttpServerResponse,
  type HttpServerError
} from "effect/http"

/**
 * Error when the request's Datastar signals are not JSON, or not a JSON object. A route that
 * leaves it unhandled answers `400`, as Effect does for a `SchemaError`.
 */
export class SignalReadError extends Data.TaggedError("SignalReadError")<{
  readonly cause: read.SignalParseError | read.SignalShapeError
}> {
  [HttpServerRespondable.symbol]() {
    return Effect.succeed(HttpServerResponse.empty({ status: 400 }))
  }
}

/**
 * Reads the current request's Datastar signals. The body is read through Effect, so other
 * readers of the same request still work.
 *
 * Fails with `SignalReadError`, or with `HttpServerError` when the body cannot be read.
 */
export const signals: Effect.Effect<
  SignalState,
  SignalReadError | HttpServerError.HttpServerError,
  HttpServerRequest.HttpServerRequest
> = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest
  const body = yield* request.text
  return yield* Effect.try({
    try: () => read.parseSignals({ method: request.method, url: request.url, body }),
    catch: (cause) => {
      if (cause instanceof read.SignalParseError || cause instanceof read.SignalShapeError) {
        return new SignalReadError({ cause })
      }
      throw cause
    }
  })
})

/**
 * Reads the signals of one `state(...)` from the current request and decodes them with an Effect
 * schema. The schema describes the state's own fields, so issue paths line up with its keys, and
 * its encoded fields must match the paths the browser sends. The default request excludes
 * state and field names starting with `_`, including nested paths. Arrays travel as whole values.
 *
 * @param state State whose signals to decode.
 * @param schema Effect schema for the state's fields. Decoding reports every issue.
 * @returns The decoded value. Fails like `signals`, or with `SchemaError`.
 */
export const decode = <
  T extends SignalState,
  const Name extends string,
  S extends Schema.Constraint
>(
  state: AnyState<T> & { readonly name: Name } & read.StateNameCheck<Name>,
  schema: S & read.SchemaFieldCheck<T, S["Encoded"]>
): Effect.Effect<
  S["Type"],
  SignalReadError | HttpServerError.HttpServerError | Schema.SchemaError,
  HttpServerRequest.HttpServerRequest | S["DecodingServices"]
> =>
  Effect.flatMap(signals, (all) =>
    Schema.decodeUnknownEffect(schema, { errors: "all" })(all[state.name])
  )

const standardIssues = SchemaIssue.makeFormatterStandardSchemaV1()

/**
 * A `SchemaError`'s issues in the Standard Schema shape, for `state.invalid(...)`:
 * `reply.signals(form.invalid(read.issues(error)))`. For every message by full path, pass them to
 * datastar-kit's `read.flattenIssues(...)`.
 */
export const issues = (error: Schema.SchemaError) => standardIssues(error.issue).issues
