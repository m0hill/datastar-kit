// Runtime checks for values that may come from untyped callers, such as plain JavaScript or a
// cast. Each is a type guard, the only place the lint rules allow `typeof`, so every check states
// what it establishes.

export const isText = (value: unknown): value is string => typeof value === "string"

export const isNumber = (value: unknown): value is number => typeof value === "number"

export const isBoolean = (value: unknown): value is boolean => typeof value === "boolean"

export const isBigInt = (value: unknown): value is bigint => typeof value === "bigint"

export const isFunction = (value: unknown): value is (...args: never[]) => unknown =>
  typeof value === "function"

/** Any non-null object, arrays included; not a function. */
export const isObject = (value: unknown): value is object =>
  typeof value === "object" && value !== null
