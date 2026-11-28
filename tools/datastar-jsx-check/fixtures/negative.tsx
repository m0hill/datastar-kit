import { state, unsafeExpression } from "datastar-kit"

const counter = state("counter", { count: 0, wrongRef: false })
const count = counter.refs.count
const customObject = { id: 1 }
const variableProps = { "custom-object": customObject }
const computedName = "custom-expression" as const
const dynamicName: string = "custom-object"
declare const unionProps:
  | { readonly id: string }
  | { readonly "custom-object": { readonly id: number } }

export const negativeFixture = (
  <main>
    <div aria-labl="misspelled" />
    <div data-shwo:key={count} />
    <div data-state={count} />
    <button data-on-click={count} />
    <my-widget data-ref={counter.refs.wrongRef} />
    <div custom-object={{ id: 1 }} />
    <div custom-expression={unsafeExpression("$count")} />
    <div {...variableProps} />
    <div {...{ [computedName]: unsafeExpression("$count") }} />
    <div {...{ [dynamicName]: customObject }} />
    <div {...unionProps} />
    <div custom-attr="value" />
  </main>
)
