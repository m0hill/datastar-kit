/**
 * The attribute-name rules rendering applies, for `@datastar-kit/oxlint-plugin`. App code does not
 * need this module: rendering applies the same rules itself.
 *
 * @module
 */
import { datastarAttributeDefinitions, datastarAttributeRoot } from "./ds/attribute-metadata.js"
import { classifyDatastarAttributeName } from "./ds/attribute-names.js"

/** How rendering reads an attribute name. */
export type AttributeNameKind =
  | { readonly _tag: "datastar" }
  | {
      readonly _tag: "custom"
      /** The name without its key or modifiers, such as `data-shwo` for `data-shwo:open__once`. */
      readonly baseName: string
    }
  | {
      /** Datastar would ignore or misread the name; `problem` names the fix. */
      readonly _tag: "invalid"
      readonly problem: string
    }

/** Reads an attribute name as rendering does: a Datastar attribute, a custom one, or invalid. */
export const inspectAttributeName = (name: string): AttributeNameKind => {
  const named = classifyDatastarAttributeName(name)
  if (named._tag === "datastar") return { _tag: "datastar" }
  if (named._tag === "invalid") return named
  const [baseName = name] = datastarAttributeRoot(name).split(":", 1)
  return { _tag: "custom", baseName }
}

/** Every Datastar attribute name rendering knows, without keys, such as `data-on`. */
export const datastarAttributeNames: readonly string[] = datastarAttributeDefinitions.map(
  (definition) => definition.name
)
