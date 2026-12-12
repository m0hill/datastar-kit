import { del, get, patch, post, put, query } from "./ds/actions.js"
import { raw, type Expr } from "./ds/expression.js"
import type { AnyState } from "./ds/state.js"
import { validate, type SchemaFieldCheck, type StateNameCheck } from "./read.js"
import type { StandardSchemaV1 } from "./standard-schema.js"
import type { SignalState } from "./types.js"

const methods = { GET: get, POST: post, PUT: put, PATCH: patch, DELETE: del, QUERY: query }

type Names<Path extends string> = Path extends `${infer Head}/${infer Tail}`
  ? Names<Head> | Names<Tail>
  : Path extends `:${infer Name}`
    ? Name
    : never

type Params<Path extends string> = [Names<Path>] extends [never]
  ? []
  : [params: Record<Names<Path>, string | number>]

/**
 * Shares a Datastar action's method, path and input state with an ordinary route.
 * Each :name occupies a whole path segment. The action sends all the usual signals.
 * The state tells the page what to place and the handler what to validate.
 */
export function endpoint<
  const Method extends keyof typeof methods,
  const Path extends `/${string}`,
  T extends SignalState,
  const Name extends string
>(method: Method, path: Path, state: AnyState<T> & { readonly name: Name } & StateNameCheck<Name>) {
  const segments = path.split("/")
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    /[?#*\\\s]/u.test(path) ||
    segments.some(
      (part) =>
        part === "." ||
        part === ".." ||
        (part.includes(":") && !/^:[a-zA-Z_][a-zA-Z0-9_]*$/u.test(part))
    )
  ) {
    throw new TypeError("Use a local path with simple :name segments, such as /issues/:id.")
  }

  const url = (...[params]: Params<Path>): string =>
    segments
      .map((part) => {
        if (!part.startsWith(":")) return part
        const key = part.slice(1)
        const values: Readonly<Record<string, string | number>> | undefined = params
        const value = values && Object.hasOwn(values, key) ? values[key] : undefined
        if (value === undefined || value === "" || value === "." || value === "..") {
          throw new TypeError(`Expected one path segment for ${part}.`)
        }
        return encodeURIComponent(value)
      })
      .join("/")

  return {
    method,
    path,
    url,
    action(...params: Params<Path>): Expr<void> {
      const action = methods[method](url(...params))
      return raw(action.toDatastarExpression(), [state.name])
    },
    validate<Schema extends StandardSchemaV1>(
      request: Request,
      schema: Schema & SchemaFieldCheck<T, StandardSchemaV1.InferInput<Schema>>
    ) {
      return validate<T, Name, Schema>(request, state, schema)
    }
  } as const
}
