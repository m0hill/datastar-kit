import type { voidTagNames } from "../src/html.js"
import type { HtmlElements } from "../src/html-attributes.js"

// Typecheck-only: `pnpm typecheck` runs this check; Vitest does not.
// A tag typed to take no children renders without a closing tag only if it is in `voidTagNames`.
type Equal<Left, Right> = [Left] extends [Right] ? ([Right] extends [Left] ? true : false) : false

type TypedVoidTags = {
  [Tag in keyof HtmlElements]-?: HtmlElements[Tag] extends { readonly children?: never }
    ? Tag
    : never
}[keyof HtmlElements]

const voidListMatchesTypes: Equal<TypedVoidTags, (typeof voidTagNames)[number]> = true
void voidListMatchesTypes
