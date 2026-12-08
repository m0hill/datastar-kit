import type { DatastarAttributeValue, DatastarEventAttributes } from "./ds/attribute-types.js"
import type { DatastarModifiedValue } from "./ds/modifiers.js"
import type { HtmlElements, HtmlGlobalAttributes } from "./html-attributes.js"
import type { HtmlChild, HtmlPropValue } from "./html.js"
import { buildElement, type JsxInput, type JsxProps, type JsxTag } from "./element.js"

/**
 * Application-registered attributes accepted by every known JSX intrinsic element.
 *
 * Augment this interface in `datastar-kit/jsx-runtime` for custom HTML attributes and Datastar
 * plugins. Registration gives the attribute an exact value type despite TypeScript deliberately
 * permitting unknown hyphenated JSX attribute names. Non-`data-*` attributes must be primitive
 * HTML values; rich values are supported only where the runtime can serialize them. Custom
 * `data-*` plugins cannot use modifier wrappers because they have no modifier metadata target.
 */
export interface CustomJsxAttributes {}

/**
 * Application-registered custom elements and their exact JSX props.
 *
 * Augment this interface in `datastar-kit/jsx-runtime`. Registered elements also receive global
 * HTML and ARIA attributes, typed Datastar attributes, children, and every property from
 * {@link CustomJsxAttributes}. Element-specific HTML attributes must use primitive values because
 * server-rendered custom elements cannot receive JavaScript objects as DOM properties.
 */
export interface CustomJsxElements {}

/**
 * Application custom events and the `detail` each carries.
 *
 * Augment this interface in `datastar-kit/jsx-runtime`, once per event, and a `client(...)`
 * function on `data-on:<name>` gets `evt.detail` typed. An unregistered custom event's detail is
 * `unknown`.
 *
 * @example
 * ```ts
 * declare module "datastar-kit/jsx-runtime" {
 *   interface CustomJsxEvents {
 *     reverse: { readonly value: string }
 *   }
 * }
 * ```
 */
export interface CustomJsxEvents {}

type CustomDataAttributeValue = Exclude<DatastarAttributeValue, DatastarModifiedValue>

type RuntimeSerializableAttributes<Attributes> = {
  [Name in keyof Attributes]: Name extends "children"
    ? Extract<Attributes[Name], HtmlChild>
    : Name extends `data-${string}`
      ? Attributes[Name] & CustomDataAttributeValue
      : Extract<Attributes[Name], HtmlPropValue>
}

type RegisteredCustomAttributes = RuntimeSerializableAttributes<CustomJsxAttributes>

type KnownIntrinsicElements = {
  [Tag in keyof HtmlElements]: HtmlElements[Tag] & RegisteredCustomAttributes
}

type CustomElementGlobalAttributes<E> = HtmlGlobalAttributes<E> & RegisteredCustomAttributes

// A custom element declared in HTMLElementTagNameMap is its own class to `el` and `data-ref`.
type CustomElementOf<Tag> = Tag extends keyof HTMLElementTagNameMap
  ? HTMLElementTagNameMap[Tag]
  : HTMLElement

type RegisteredCustomElements = {
  [Tag in keyof CustomJsxElements]: RuntimeSerializableAttributes<CustomJsxElements[Tag]> &
    CustomElementGlobalAttributes<CustomElementOf<Tag>>
}

/**
 * Props for every intrinsic element, shared by `h()` and JSX.
 *
 * Known HTML and SVG tags get typed attributes and editor autocomplete. Unregistered custom
 * element names must contain a hyphen and retain loose props. Augment {@link CustomJsxElements}
 * to give a custom element exact element-specific, global HTML, ARIA, and Datastar props.
 */
export interface IntrinsicElementProps extends KnownIntrinsicElements, RegisteredCustomElements {
  [tagName: `${string}-${string}`]:
    | (JsxProps & DatastarEventAttributes<HTMLElement>)
    | {
        [Tag in keyof CustomJsxElements]: RuntimeSerializableAttributes<CustomJsxElements[Tag]> &
          CustomElementGlobalAttributes<never>
      }[keyof CustomJsxElements]
}

/**
 * Compiler-only JSX fragment export for the automatic JSX runtime.
 *
 * @internal
 */
export { Fragment } from "./element.js"

/**
 * Compiler-only entrypoint for TypeScript's automatic JSX runtime.
 *
 * @internal
 * @param tag Intrinsic tag or function component, `Fragment` included.
 * @param input Props supplied by the JSX transform.
 * @param _key JSX key consumed by the compiler/runtime boundary.
 * @returns A Datastar Kit HTML node or fragment.
 */
export const jsx = (tag: JsxTag, input: JsxInput | null, _key?: string | number): HtmlChild =>
  buildElement(tag, input)

/**
 * Compiler-only entrypoint for JSX calls with static children.
 *
 * @internal
 */
export const jsxs = jsx

/**
 * TypeScript JSX namespace for `jsxImportSource: "datastar-kit"`.
 *
 * @internal
 */
export namespace JSX {
  /** Renderable JSX element type. */
  export type Element = HtmlChild
  /** Tells TypeScript that JSX children are passed through a `children` prop. */
  export interface ElementChildrenAttribute {
    children: {}
  }
  /** Compiler-managed attributes accepted by all JSX elements. */
  export interface IntrinsicAttributes {
    key?: string | number
  }
  /**
   * Intrinsic HTML element props accepted by this runtime.
   *
   * Known HTML and SVG tags get typed attributes and editor autocomplete. Unregistered custom
   * element names must contain a hyphen and retain loose props. Augment {@link CustomJsxElements}
   * to give a custom element exact element-specific, global HTML, ARIA, and Datastar props.
   */
  export interface IntrinsicElements extends IntrinsicElementProps {}
}
