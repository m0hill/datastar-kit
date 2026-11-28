/** Type-safe primitive custom `data-*` attribute helpers. */
export { dataAttrs } from "./data-attributes.js"
export type { DataAttributes } from "./data-attributes.js"
export { ActionNameError, action, del, get, patch, post, put, query } from "./ds/actions.js"
export type { FetchActionOptions } from "./ds/actions.js"

export type {
  DatastarAttributeExpression,
  DatastarAttributes,
  DatastarAttributeValue,
  DatastarBindAttribute,
  DatastarDynamicAttributeValue,
  DatastarEffectExpression,
  DatastarEventName,
  DatastarSignalPatch,
  DatastarFile,
  DatastarModifiable,
  DatastarReadableExpression,
  DatastarReadableValue,
  DatastarSignalFilterInput,
  DatastarSignalReference,
  DatastarStyleExpression,
  DatastarStyleValue,
  DatastarTextExpression,
  DatastarTextValue,
  DatastarTruthyExpression
} from "./ds/attribute-types.js"
export type { SignalFilter, SignalFilterPaths, SignalPath } from "./ds/signal-filter.js"

export { preserve } from "./ds/attributes.js"
export { DatastarAttributeError } from "./ds/attribute-authoring.js"

export { ExpressionTextError, unsafeExpression } from "./ds/expression.js"
export { UnplacedSignalError } from "./ds/page-signals.js"
export { client, ClientFunctionError } from "./ds/client.js"
export type {
  AnyClientFn,
  ClientArgs,
  ClientArgsIn,
  ClientContext,
  ClientFetchOptions,
  ClientFn,
  ClientSignals,
  CommandMethod,
  CommandTarget,
  SignalsOf
} from "./ds/client.js"
export type { Expr, ExprInput } from "./ds/expression.js"

export { mod } from "./ds/modifiers.js"
export type {
  CaseModifier,
  DatastarModifierOptions,
  DebounceModifierOptions,
  ThrottleModifierOptions,
  TimingModifierOptions
} from "./ds/modifiers.js"

export { ref, SignalNameError } from "./ds/signals.js"
export type { Ref, Signal, SignalStateInput, SignalTarget, SignalValueInput } from "./ds/signals.js"

export { state } from "./ds/state.js"
export type { AnyState, State, StateErrorRefs, StatePatch, StateSignalRefs } from "./ds/state.js"

export { command, CommandRequestError } from "./command.js"
export type {
  BoundCommand,
  Command,
  CommandContext,
  CommandParams,
  FormFields,
  FormSchemaCheck,
  PathParamNames
} from "./command.js"
/** SSE event chunk helpers for `reply.stream()`. */
export * as event from "./event.js"
/** Request-boundary helpers: decode, validate, and group validation issues. */
export * as read from "./read.js"
/** Native `Response` helpers for Datastar handlers. */
export * as reply from "./reply.js"

export type {
  AriaAttributes,
  AriaRole,
  HtmlElements,
  HtmlGlobalAttributes,
  HtmlVoidGlobalAttributes,
  SvgElementAttributes
} from "./html-attributes.js"
export { Fragment, h } from "./element.js"
export type { ElementFactory, ElementTagFunctions } from "./element.js"
export { HtmlNameError, renderToString, unsafeHtml } from "./html.js"
export type { HtmlChild, HtmlNode, HtmlProps, HtmlPropValue } from "./html.js"
/**
 * @internal The classic factory TypeScript and esbuild import for a JSX element whose `key`
 * follows a spread. It is `h()`.
 */
// oxlint-disable-next-line anti-slop/no-unneeded-import-alias -- compilers import this exact name.
export { h as createElement } from "./element.js"
export type { JsxProps } from "./element.js"
export type {
  CustomJsxAttributes,
  CustomJsxElements,
  CustomJsxEvents,
  IntrinsicElementProps
} from "./jsx-runtime.js"
export type { SignalState, SignalValue } from "./types.js"
