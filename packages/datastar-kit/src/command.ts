/**
 * Commands: the short writes of a Datastar page, declared once.
 *
 * A command names its method, its path, the state it reads, and the schema that state must pass.
 * The view binds it to a target with `.at(params)` and puts that on an attribute, or passes it to
 * a `client(...)` function to send. The server answers it with `.handle(request, fn)`, which reads
 * the path's params, validates the state, and shows failed validation on the page by itself.
 */
import { ExprBase, type Expr } from "./ds/expression.js"
import { pathsSource } from "./ds/signal-filter.js"
import type { State } from "./ds/state.js"
import { validate, type SchemaFieldCheck } from "./read.js"
import { signals as replySignals } from "./reply.js"
import type { StandardSchemaV1 } from "./standard-schema.js"
import type { SignalState } from "./types.js"

/** The methods a command writes with. Reads belong to the page and its stream. */
export type CommandMethod = "post" | "put" | "patch" | "delete"

/** The `:name` params of a path pattern, such as `"id"` for `"/issues/:id/rename"`. */
export type PathParamNames<Path extends string> =
  Path extends `${string}:${infer Param}/${infer Rest}`
    ? Param | PathParamNames<`/${Rest}`>
    : Path extends `${string}:${infer Param}`
      ? Param
      : never

/** The values `.at(...)` fills a path's params with. */
export type CommandParams<Path extends string> = {
  readonly [Name in PathParamNames<Path>]: string | number
}

/**
 * A command bound to its params: plain JSON the browser can carry, such as in the args of a
 * `client(...)` function, where `send(target)` runs it.
 */
export interface CommandTarget {
  readonly method: CommandMethod
  readonly url: string
  /** Source of the regular expression that selects the signals the command sends. */
  readonly include: string
}

/** A bound command, which an attribute such as `data-on:submit` also takes as its action. */
export type BoundCommand = CommandTarget & Expr<void>

/** What a command's handler receives. */
export interface CommandContext<Path extends string, Input> {
  /** The path's params, read from the request URL and decoded. */
  readonly params: { readonly [Name in PathParamNames<Path>]: string }
  /** The command's state, validated by its schema; `undefined` for a command without one. */
  readonly input: Input
  readonly request: Request
}

/** A command declared with `command(...)`. */
export interface Command<Path extends string, Input> {
  readonly method: CommandMethod
  /** The path pattern, such as `"/issues/:id/rename"`, to register with your router. */
  readonly path: Path
  /** Binds the path's params, URL-encoded, so the browser never builds the URL itself. */
  at(
    ...params: PathParamNames<Path> extends never ? [] : [params: CommandParams<Path>]
  ): BoundCommand
  /**
   * Answers a request for this command. It reads the path's params from the request URL and
   * validates the command's state. When validation fails it replies with the state's validation
   * messages, `state.invalid(issues)`, without calling `run`.
   *
   * @throws {@link CommandRequestError} When the request's method or path is not this command's.
   */
  handle(
    request: Request,
    run: (context: CommandContext<Path, Input>) => Response | Promise<Response>
  ): Promise<Response>
}

/** Error thrown when a command handles a request that its method or path does not match. */
export class CommandRequestError extends Error {
  constructor(
    readonly method: CommandMethod,
    readonly path: string,
    readonly request: Request
  ) {
    super(
      `${request.method} ${new URL(request.url).pathname} is not the command ${method.toUpperCase()} ${path}. Register the command's handler under its own method and path.`
    )
  }
}

// A pattern no signal path matches: a command without a state sends no signals.
const nothing = "(?!)"

class BoundCommandExpr extends ExprBase<void> implements CommandTarget {
  constructor(
    readonly method: CommandMethod,
    readonly url: string,
    readonly include: string
  ) {
    super()
  }

  toDatastarExpression(): string {
    return `@${this.method}(${JSON.stringify(this.url)}, {filterSignals: {include: new RegExp(${JSON.stringify(this.include)})}})`
  }

  // In a `client(...)` function's args, only the target travels.
  toJSON(): CommandTarget {
    return { method: this.method, url: this.url, include: this.include }
  }
}

const paramPattern = /:([A-Za-z_$][\w$]*)/g

const escapeRegExp = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")

const build = <Path extends string, Input>(
  method: CommandMethod,
  path: Path,
  state: State<SignalState> | undefined,
  read: (request: Request) => Promise<StandardSchemaV1.Result<Input>>
): Command<Path, Input> => {
  const include = state === undefined ? nothing : pathsSource([state])
  const names = [...path.matchAll(paramPattern)].map((match) => match[1] ?? "")
  // Matched against the end of the pathname, so an app mounted under a base path still matches.
  const matcher = new RegExp(
    `${path
      .split(paramPattern)
      .map((part, index) => (index % 2 === 1 ? "([^/]+)" : escapeRegExp(part)))
      .join("")}$`
  )

  return {
    method,
    path,
    at(...params) {
      const values: Readonly<Record<string, string | number>> = params[0] ?? {}
      const url = path.replaceAll(paramPattern, (_, name: string) => {
        const value = values[name]
        if (value === undefined) {
          throw new TypeError(`${method.toUpperCase()} ${path} needs a value for :${name}.`)
        }
        return encodeURIComponent(String(value))
      })
      return new BoundCommandExpr(method, url, include)
    },
    async handle(request, run) {
      const matched = matcher.exec(new URL(request.url).pathname)
      if (request.method.toLowerCase() !== method || matched === null) {
        throw new CommandRequestError(method, path, request)
      }
      const result = await read(request)
      if (result.issues !== undefined) {
        return state === undefined
          ? new Response(null, { status: 400 })
          : replySignals(state.invalid(result.issues))
      }
      const params = Object.fromEntries(
        names.map((name, index) => [name, decodeURIComponent(matched[index + 1] ?? "")])
      )
      // SAFETY: `names` lists exactly the params of `path`, so the record has every param.
      return run({
        params: params as CommandContext<Path, Input>["params"],
        input: result.value,
        request
      })
    }
  }
}

/**
 * Declares a command without input: it sends no signals.
 *
 * @example
 * ```ts
 * const ArchiveIssue = command("post", "/issues/:id/archive")
 * <button data-on:click={ArchiveIssue.at({ id: issue.id })}>Archive</button>
 * ```
 */
export function command<const Path extends string>(
  method: CommandMethod,
  path: Path
): Command<Path, undefined>

/**
 * Declares a command that sends a state, validated by a schema.
 *
 * @example
 * ```ts
 * const RenameIssue = command("post", "/issues/:id/rename", {
 *   state: titleForm,
 *   input: z.object({ title: z.string().trim().min(1, "Name the issue") })
 * })
 *
 * <form data-on:submit={mod(RenameIssue.at({ id: issue.id }), { prevent: true })}>…</form>
 *
 * app.post(RenameIssue.path, (c) =>
 *   RenameIssue.handle(c.req.raw, async ({ params, input }) => {
 *     await issues.rename(Number(params.id), input.title)
 *     return reply.signals(titleForm.reset())
 *   })
 * )
 * ```
 */
export function command<
  const Path extends string,
  T extends SignalState,
  Name extends string,
  Schema extends StandardSchemaV1
>(
  method: CommandMethod,
  path: Path,
  options: {
    readonly state: State<T, Name>
    readonly input: Schema & SchemaFieldCheck<T, StandardSchemaV1.InferInput<Schema>>
  }
): Command<Path, StandardSchemaV1.InferOutput<Schema>>

export function command(
  method: CommandMethod,
  path: string,
  options?: { readonly state: State<SignalState>; readonly input: StandardSchemaV1 }
): Command<string, unknown> {
  if (options === undefined) {
    return build(method, path, undefined, () => Promise.resolve({ value: undefined }))
  }
  const { state, input } = options
  return build(method, path, state, (request) => validate(request, state, input))
}
