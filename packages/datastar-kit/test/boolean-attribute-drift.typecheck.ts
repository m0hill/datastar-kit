import type { booleanAttributeNames } from "../src/html.js"
import type { HtmlElements } from "../src/html-attributes.js"
import type { datastarAttributeDefinitions } from "../src/ds/attribute-metadata.js"
import type { DatastarAttributes } from "../src/ds/attribute-types.js"

// Typecheck-only: `pnpm typecheck` runs this check; Vitest does not.
// An attribute typed to take `true` renders bare only if it is in `booleanAttributeNames`; otherwise
// `false` renders as the text "false", which the browser reads as present. `aria-*` attributes, and
// others that take the exact text "true", are string-valued, so `true` renders as "true" there.
type Equal<Left, Right> = [Left] extends [Right] ? ([Right] extends [Left] ? true : false) : false

type PresenceNames<Props> = Props extends unknown
  ? {
      [Name in keyof Props]-?: Name extends `data-${string}` | `aria-${string}` | "children"
        ? never
        : Name extends Lowercase<Name & string>
          ? true extends Props[Name]
            ? string extends Props[Name]
              ? Name
              : "true" extends Props[Name]
                ? never
                : Name
            : never
          : never
    }[keyof Props]
  : never

type TypedPresenceNames = PresenceNames<HtmlElements[keyof HtmlElements]>
type ListedPresenceNames = (typeof booleanAttributeNames)[number]

const presenceListMatchesTypes: Equal<TypedPresenceNames, ListedPresenceNames> = true
void presenceListMatchesTypes

// The same rule for Datastar's own attributes: one typed to take `false` must be flagged as a
// presence attribute, or `false` renders as "false", which Datastar reads as present. An attribute
// that takes expression source renders `false` as the expression `false` instead.
type DatastarDefinition = (typeof datastarAttributeDefinitions)[number]
type ExpressionNames = Extract<
  DatastarDefinition,
  { readonly expression: readonly ["exact", ...string[]] }
>["name"]
type TypedDatastarPresence = {
  [Name in keyof DatastarAttributes]-?: Name extends `${string}:${string}`
    ? never
    : Name extends ExpressionNames
      ? never
      : false extends DatastarAttributes[Name]
        ? Name
        : never
}[keyof DatastarAttributes]
type FlaggedDatastarPresence = Extract<
  DatastarDefinition,
  { readonly presence: readonly ["exact", ...string[]] }
>["name"]

const datastarPresenceMatchesTypes: Equal<TypedDatastarPresence, FlaggedDatastarPresence> = true
void datastarPresenceMatchesTypes
